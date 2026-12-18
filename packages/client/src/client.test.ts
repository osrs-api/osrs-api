import { describe, expect, it } from "vitest";
import { createOsrsApi, OsrsApiError } from "./index.js";

type Handler = (request: Request) => Response | Promise<Response>;

function apiWith(handler: Handler, options: { apiKey?: string } = {}) {
  const requests: Request[] = [];
  const api = createOsrsApi({
    baseUrl: "https://api.example.test/",
    ...options,
    fetch: async (request) => {
      requests.push(request);
      return handler(request);
    },
  });
  return { api, requests };
}

const json = (body: unknown, status = 200) => Response.json(body, { status });

describe("requests", () => {
  it("builds the URL from the base, the path and the filters", async () => {
    const { api, requests } = apiWith(() => json({ data: [], total: 0, limit: 50, offset: 0 }));
    await api.items.list({ name: "Abyssal whip", kind: "noted,placeholder", limit: 5 });
    const url = new URL(requests[0]!.url);
    expect(url.origin + url.pathname).toBe("https://api.example.test/items");
    expect(Object.fromEntries(url.searchParams)).toEqual({ name: "Abyssal whip", kind: "noted,placeholder", limit: "5" });
  });

  it("puts the id in the path for each entity type", async () => {
    const { api, requests } = apiWith(() => json({ id: 1, relations: [] }));
    await api.items.get(4151);
    await api.npcs.get(8061);
    await api.objects.get(2);
    expect(requests.map((r) => new URL(r.url).pathname)).toEqual(["/items/4151", "/npcs/8061", "/objects/2"]);
  });

  it("sends the API key as a bearer token only when one is set", async () => {
    const keyed = apiWith(() => json({}), { apiKey: "secret" });
    await keyed.api.revision();
    expect(keyed.requests[0]!.headers.get("Authorization")).toBe("Bearer secret");
    const open = apiWith(() => json({}));
    await open.api.revision();
    expect(open.requests[0]!.headers.get("Authorization")).toBeNull();
  });

  it("passes an abort signal through so a query library can cancel", async () => {
    const controller = new AbortController();
    const { api } = apiWith(async (request) => {
      await new Promise((resolve) => request.signal.addEventListener("abort", resolve));
      throw request.signal.reason;
    });
    const pending = api.items.get(1, { signal: controller.signal });
    controller.abort();
    await expect(pending).rejects.toThrow();
  });
});

describe("errors", () => {
  it("throws OsrsApiError with the status and the server's message", async () => {
    const { api } = apiWith(() => json({ error: "No item with id 9" }, 404));
    const error = await api.items.get(9).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(OsrsApiError);
    expect(error).toMatchObject({ status: 404, message: "No item with id 9", name: "OsrsApiError" });
  });

  it("covers the key, rate limit and loading cases the server can answer", async () => {
    for (const [status, message] of [[401, "Missing or invalid API key"], [429, "Rate limit exceeded"], [503, "Game data has not been loaded yet"]] as const) {
      const { api } = apiWith(() => json({ error: message }, status));
      await expect(api.npcs.list()).rejects.toMatchObject({ status, message });
    }
  });

  it("falls back to the status text when the body is not the usual error shape", async () => {
    const { api } = apiWith(() => new Response("Internal Server Error", { status: 500, statusText: "Internal Server Error" }));
    await expect(api.objects.list()).rejects.toMatchObject({ status: 500, message: "Internal Server Error" });
  });

  it("lets network failures through untouched", async () => {
    const { api } = apiWith(() => {
      throw new TypeError("fetch failed");
    });
    await expect(api.revision()).rejects.toThrow("fetch failed");
  });
});
