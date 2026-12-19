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

  it("reaches the enum, struct, param and sprite routes with their own filters", async () => {
    const { api, requests } = apiWith(() => json({ id: 1 }));
    await api.enums.get(55);
    await api.structs.get(10);
    await api.params.get(2);
    await api.sprites.get(299);
    await api.enums.list({ keyType: "int", valueType: "item" });
    await api.structs.list({ param: 506 });
    await api.params.list({ type: "string" });
    await api.sprites.list({ q: "cross" });
    expect(requests.map((r) => new URL(r.url).pathname + new URL(r.url).search)).toEqual([
      "/enums/55",
      "/structs/10",
      "/params/2",
      "/sprites/299",
      "/enums?keyType=int&valueType=item",
      "/structs?param=506",
      "/params?type=string",
      "/sprites?q=cross",
    ]);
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

describe("sprite images", () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);

  it("fetches a frame as a Blob, from frame 0 unless told otherwise", async () => {
    const { api, requests } = apiWith(() => new Response(png, { headers: { "Content-Type": "image/png" } }));
    const blob = await api.sprites.png(9, 2);
    expect(blob.type).toBe("image/png");
    expect([...new Uint8Array(await blob.arrayBuffer())]).toEqual([...png]);
    await api.sprites.png(9);
    expect(requests.map((r) => new URL(r.url).pathname)).toEqual(["/sprites/9/2.png", "/sprites/9/0.png"]);
  });

  it("sends the API key with the image request", async () => {
    const { api, requests } = apiWith(() => new Response(png), { apiKey: "secret" });
    await api.sprites.png(1);
    expect(requests[0]!.headers.get("Authorization")).toBe("Bearer secret");
  });

  it("throws OsrsApiError, not a broken Blob, for a missing frame", async () => {
    const { api } = apiWith(() => json({ error: "No frame 5 of sprite 1" }, 404));
    await expect(api.sprites.png(1, 5)).rejects.toMatchObject({ name: "OsrsApiError", status: 404, message: "No frame 5 of sprite 1" });
  });

  it("builds an image URL without doubling the slash from the base URL", () => {
    const { api } = apiWith(() => json({}));
    expect(api.sprites.pngUrl(299, 3)).toBe("https://api.example.test/sprites/299/3.png");
    expect(api.sprites.pngUrl(299)).toBe("https://api.example.test/sprites/299/0.png");
  });
});

describe("item icons", () => {
  it("fetches the icon as a Blob and builds its URL", async () => {
    const { api, requests } = apiWith(() => new Response(new Uint8Array([1]), { headers: { "Content-Type": "image/png" } }));
    expect((await api.icons.png(4151)).type).toBe("image/png");
    expect(new URL(requests[0]!.url).pathname).toBe("/items/4151/icon.png");
    expect(api.icons.url(4151)).toBe("https://api.example.test/items/4151/icon.png");
  });
});

describe("NPC images", () => {
  it("fetches either picture as a Blob and builds its URL", async () => {
    const { api, requests } = apiWith(() => new Response(new Uint8Array([1]), { headers: { "Content-Type": "image/png" } }));
    expect((await api.npcImages.png(3105, "chathead")).type).toBe("image/png");
    expect(new URL(requests[0]!.url).pathname).toBe("/npcs/3105/chathead.png");
    expect(api.npcImages.url(3105)).toBe("https://api.example.test/npcs/3105/image.png");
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

describe("map", () => {
  it("asks for a region's ground and an object's placements", async () => {
    const { api, requests } = apiWith(() => json({}));
    await api.map.terrain(12850, { plane: 0 });
    await api.objects.locations(1276, { limit: 10 });
    expect(requests.map((request) => new URL(request.url)).map((url) => url.pathname + url.search)).toEqual([
      "/map/regions/12850/terrain?plane=0",
      "/objects/1276/locations?limit=10",
    ]);
  });
});
