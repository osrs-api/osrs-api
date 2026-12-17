import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp, type AppOptions } from "./app.js";
import { buildEntities } from "./decode.js";
import { createDatabase, populate } from "./db.js";
import { fixtureItems, fixtureNpcs, fixtureObjects } from "./testing/fixtures.js";

const db = createDatabase(":memory:");
const { entities, relations } = buildEntities(fixtureItems, fixtureNpcs, fixtureObjects);
populate(db, entities, relations, { cacheId: "1" });

const appWith = (options: AppOptions) => createApp(() => db, options);
const from = (address: string, headers: Record<string, string> = {}) => ({ headers: { "X-Forwarded-For": address, ...headers } });

describe("CORS", () => {
  it("is open to any origin by default and answers preflights", async () => {
    const app = appWith({});
    const response = await app.request("/items/4151", { headers: { Origin: "https://example.test" } });
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    const preflight = await app.request("/items", {
      method: "OPTIONS",
      headers: { Origin: "https://example.test", "Access-Control-Request-Method": "GET", "Access-Control-Request-Headers": "authorization" },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-headers")).toContain("Authorization");
  });

  it("can be limited to named origins", async () => {
    const app = appWith({ corsOrigin: ["https://mine.test"] });
    const allowed = await app.request("/items", { headers: { Origin: "https://mine.test" } });
    const other = await app.request("/items", { headers: { Origin: "https://other.test" } });
    expect(allowed.headers.get("access-control-allow-origin")).toBe("https://mine.test");
    expect(other.headers.get("access-control-allow-origin")).toBeNull();
  });
});

describe("API key", () => {
  const app = appWith({ apiKeys: ["secret-one", "secret-two"] });
  const status = async (path: string, token?: string) =>
    (await app.request(path, token ? { headers: { Authorization: `Bearer ${token}` } } : {})).status;

  it("rejects data requests without a valid key", async () => {
    expect(await status("/items")).toBe(401);
    expect(await status("/items", "wrong")).toBe(401);
    expect(await status("/revision")).toBe(401);
    expect(await (await app.request("/items")).json()).toMatchObject({ error: expect.stringContaining("API key") });
  });

  it("accepts any configured key", async () => {
    expect(await status("/items/4151", "secret-one")).toBe(200);
    expect(await status("/items/4151", "secret-two")).toBe(200);
  });

  it("leaves health, docs and the spec open", async () => {
    expect(await status("/health")).toBe(200);
    expect(await status("/docs")).toBe(200);
    expect(await status("/openapi.json")).toBe(200);
  });

  it("does not block preflights, which browsers send without credentials", async () => {
    const preflight = await app.request("/items", { method: "OPTIONS", headers: { Origin: "https://x.test", "Access-Control-Request-Method": "GET" } });
    expect(preflight.status).toBe(204);
  });

  it("is off when no key is configured", async () => {
    expect((await appWith({}).request("/items")).status).toBe(200);
  });
});

describe("rate limit", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("blocks a client past its limit, with headers saying when to retry", async () => {
    const app = appWith({ rateLimitPerMinute: 2, trustProxyHops: 1 });
    const first = await app.request("/items", from("1.1.1.1"));
    expect(first.headers.get("RateLimit-Limit")).toBe("2");
    expect(first.headers.get("RateLimit-Remaining")).toBe("1");
    expect((await app.request("/items", from("1.1.1.1"))).status).toBe(200);
    const blocked = await app.request("/items", from("1.1.1.1"));
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("Retry-After")).toBe("60");
    expect(await blocked.json()).toEqual({ error: "Rate limit exceeded" });
  });

  it("counts clients separately and resets after a minute", async () => {
    const app = appWith({ rateLimitPerMinute: 1, trustProxyHops: 1 });
    expect((await app.request("/items", from("1.1.1.1"))).status).toBe(200);
    expect((await app.request("/items", from("2.2.2.2"))).status).toBe(200);
    expect((await app.request("/items", from("1.1.1.1"))).status).toBe(429);
    vi.advanceTimersByTime(60_001);
    expect((await app.request("/items", from("1.1.1.1"))).status).toBe(200);
  });

  it("never limits health checks", async () => {
    const app = appWith({ rateLimitPerMinute: 1 });
    for (let i = 0; i < 5; i++) expect((await app.request("/health")).status).toBe(200);
  });

  it("ignores X-Forwarded-For unless told a proxy is in front, so it cannot be spoofed", async () => {
    const app = appWith({ rateLimitPerMinute: 1 });
    expect((await app.request("/items", from("1.1.1.1"))).status).toBe(200);
    expect((await app.request("/items", from("9.9.9.9"))).status).toBe(429);
  });

  it("trusts only the entry the nearest proxy added, not what the client claimed", async () => {
    const app = appWith({ rateLimitPerMinute: 1, trustProxyHops: 1 });
    expect((await app.request("/items", from("6.6.6.6, 1.1.1.1"))).status).toBe(200);
    expect((await app.request("/items", from("7.7.7.7, 1.1.1.1"))).status).toBe(429);
  });

  it("counts failed key attempts, so keys cannot be guessed freely", async () => {
    const app = appWith({ apiKeys: ["k"], rateLimitPerMinute: 2, trustProxyHops: 1 });
    await app.request("/items", from("1.1.1.1"));
    await app.request("/items", from("1.1.1.1"));
    const correct = await app.request("/items", from("1.1.1.1", { Authorization: "Bearer k" }));
    expect(correct.status).toBe(429);
  });
});
