import { describe, expect, it } from "vitest";
import { createApp, type AppOptions } from "./app.js";
import { buildEntities } from "./decode.js";
import { createDatabase, populate } from "./db.js";
import { fixtureItems, fixtureNpcs, fixtureObjects } from "./testing/fixtures.js";

const db = createDatabase(":memory:");
const { entities, relations } = buildEntities(fixtureItems, fixtureNpcs, fixtureObjects);
populate(db, entities, relations, { cacheId: "1" });
const appWith = (options: AppOptions = {}) => createApp(() => db, options);

describe("caching headers", () => {
  it("lets anyone cache data responses for a few minutes and tags them with an ETag", async () => {
    for (const path of ["/items", "/items/4151", "/npcs", "/npcs/200", "/objects", "/objects/2"]) {
      const response = await appWith().request(path);
      expect(response.status).toBe(200);
      expect(response.headers.get("Cache-Control"), path).toBe("public, max-age=300");
      expect(response.headers.get("ETag"), path).toMatch(/^"[^"]+"$/);
    }
  });

  it("answers an unchanged request with an empty 304 that keeps the cache headers", async () => {
    const app = appWith();
    const first = await app.request("/items/4151", { headers: { Origin: "https://example.test" } });
    const etag = first.headers.get("ETag")!;
    const again = await app.request("/items/4151", { headers: { "If-None-Match": etag, Origin: "https://example.test" } });
    expect(again.status).toBe(304);
    expect(await again.text()).toBe("");
    expect(again.headers.get("Cache-Control")).toBe("public, max-age=300");
    expect(again.headers.get("Access-Control-Allow-Origin")).toBe("*");
  });

  it("keeps the rate limit headers on a 304 so scripts can still see their budget", async () => {
    const app = appWith({ rateLimitPerMinute: 10, trustProxyHops: 1 });
    const headers = { "X-Forwarded-For": "1.1.1.1" };
    const etag = (await app.request("/items/4151", { headers })).headers.get("ETag")!;
    const again = await app.request("/items/4151", { headers: { ...headers, "If-None-Match": etag } });
    expect(again.status).toBe(304);
    expect(again.headers.get("RateLimit-Limit")).toBe("10");
    expect(again.headers.get("RateLimit-Remaining")).toBe("8");
  });

  it("gives different content a different ETag", async () => {
    const app = appWith();
    const [a, b] = await Promise.all([app.request("/items/4151"), app.request("/items/995")]);
    expect(a.headers.get("ETag")).not.toBe(b.headers.get("ETag"));
    const stale = await app.request("/items/995", { headers: { "If-None-Match": a.headers.get("ETag")! } });
    expect(stale.status).toBe(200);
  });

  it("marks keyed responses private so a shared cache cannot reuse them for someone without a key", async () => {
    const app = appWith({ apiKeys: ["k"] });
    const response = await app.request("/items/4151", { headers: { Authorization: "Bearer k" } });
    expect(response.headers.get("Cache-Control")).toBe("private, max-age=300");
  });

  it("does not cache errors, the status route or the loading state", async () => {
    const app = appWith();
    for (const path of ["/items/999999", "/items/abc", "/items?limit=0", "/revision", "/health"]) {
      expect((await app.request(path)).headers.get("Cache-Control"), path).toBeNull();
    }
    const empty = createApp();
    expect((await empty.request("/items")).headers.get("Cache-Control")).toBeNull();
  });
});
