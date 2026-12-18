import { describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { buildEntities } from "./decode.js";
import { createDatabase, populate, SCHEMA_VERSION } from "./db.js";
import { fixtureItems, fixtureNpcs, fixtureObjects } from "./testing/fixtures.js";

const { entities, relations } = buildEntities(fixtureItems, fixtureNpcs, fixtureObjects);
const db = createDatabase(":memory:");
populate(db, entities, relations, { cacheId: "2807", loadedAt: "2026-12-17T00:00:00Z" });
const app = createApp(() => db);

async function get(path: string) {
  const response = await app.request(path);
  return { status: response.status, body: (await response.json()) as Record<string, any> };
}

describe("list endpoints", () => {
  it("returns only real entities by default", async () => {
    const { body } = await get("/items");
    expect(body.data.map((i: { id: number }) => i.id)).toEqual([8, 995, 4151]);
    expect(body.total).toBe(3);
  });

  it("returns every kind with kind=all", async () => {
    const { body } = await get("/items?kind=all");
    expect(body.total).toBe(9);
  });

  it("filters to the requested kinds", async () => {
    const { body } = await get("/items?kind=noted,placeholder");
    expect(body.data.map((i: { id: number }) => i.id)).toEqual([4152, 14032]);
  });

  it("matches names exactly regardless of case, and by substring with q", async () => {
    expect((await get("/items?name=abyssal%20WHIP")).body.total).toBe(1);
    expect((await get("/items?name=Abyssal%20whip&kind=all")).body.data.map((i: { id: number }) => i.id)).toEqual([4151, 4152, 14032]);
    expect((await get("/items?q=whip")).body.total).toBe(1);
    expect((await get("/npcs?q=goblin")).body.data.map((n: { id: number }) => n.id)).toEqual([200, 201, 202]);
  });

  it("treats LIKE wildcards in q literally", async () => {
    expect((await get("/items?q=%25")).body.data.map((i: { id: number }) => i.id)).toEqual([8]);
    expect((await get("/items?q=_")).body.data.map((i: { id: number }) => i.id)).toEqual([8]);
  });

  it("pages results", async () => {
    const { body } = await get("/items?kind=all&limit=2&offset=1");
    expect(body.data).toHaveLength(2);
    expect(body).toMatchObject({ total: 9, limit: 2, offset: 1 });
  });

  it("shows shells only when asked", async () => {
    expect((await get("/npcs")).body.data.map((n: { id: number }) => n.id)).toEqual([200, 201, 202]);
    expect((await get("/npcs?kind=shell")).body.data.map((n: { id: number }) => n.id)).toEqual([100]);
  });

  it("rejects bad parameters", async () => {
    expect((await get("/items?limit=0")).status).toBe(400);
    expect((await get("/items?limit=501")).status).toBe(400);
    expect((await get("/items?offset=-1")).status).toBe(400);
    expect((await get("/items?kind=shell")).status).toBe(400);
    expect((await get("/npcs?kind=noted")).status).toBe(400);
  });
});

describe("detail endpoints", () => {
  it("returns the entity with its curated fields and links to its copies", async () => {
    const { status, body } = await get("/items/4151");
    expect(status).toBe(200);
    expect(body).toMatchObject({ id: 4151, name: "Abyssal whip", kind: "item", cost: 120001, weight: 453 });
    expect(body.relations).toEqual([
      { relation: "noted_form", id: 4152, name: "Abyssal whip", kind: "noted" },
      { relation: "placeholder", id: 14032, name: "Abyssal whip", kind: "placeholder" },
    ]);
  });

  it("serves variants by id too, pointing back at the real item", async () => {
    const { body } = await get("/items/4152");
    expect(body).toMatchObject({ kind: "noted" });
    expect(body.relations).toEqual([{ relation: "unnoted_form", id: 4151, name: "Abyssal whip", kind: "item" }]);
  });

  it("lists the children of a transform shell with the conditions that select them", async () => {
    const { body } = await get("/npcs/100");
    expect(body).toMatchObject({ kind: "shell", name: null });
    expect(body.relations).toEqual([
      { relation: "transforms_to", id: 200, name: "Goblin", kind: "npc", condition: { varbit: 7, value: 1 } },
      { relation: "transforms_to", id: 201, name: "Goblin champion", kind: "npc", condition: { varbit: 7, value: 2 } },
      { relation: "transforms_to", id: 202, name: "Goblin corpse", kind: "npc", condition: { varbit: 7, otherwise: true } },
    ]);
  });

  it("tells a child which shell can produce it", async () => {
    const { body } = await get("/npcs/200");
    expect(body.relations).toEqual([
      { relation: "transforms_from", id: 100, name: null, kind: "shell", condition: { varbit: 7, value: 1 } },
    ]);
  });

  it("supports objects", async () => {
    const { body } = await get("/objects/1");
    expect(body.relations).toEqual([
      { relation: "transforms_to", id: 2, name: "Open door", kind: "object", condition: { varp: 3, value: 0 } },
    ]);
  });

  it("returns 404 for an unknown id and 400 for a malformed one", async () => {
    expect((await get("/items/999999")).status).toBe(404);
    expect((await get("/items/abc")).status).toBe(400);
    expect((await get("/items/-1")).status).toBe(400);
    expect((await get("/items/1.5")).status).toBe(400);
  });
});

describe("revision and missing data", () => {
  it("reports what was loaded", async () => {
    expect((await get("/revision")).body).toEqual({ cacheId: "2807", loadedAt: "2026-12-17T00:00:00Z", schema: String(SCHEMA_VERSION) });
  });

  it("shows a failed first download even though no data has loaded", async () => {
    const status = { lastCheckedAt: "2026-12-18T00:00:00Z", lastCheckResult: "failed", lastError: "offline" };
    const empty = createApp(() => undefined, { getUpdateStatus: () => status });
    expect(await (await empty.request("/revision")).json()).toEqual(status);
  });

  it("adds the update status when the server provides one", async () => {
    const status = { lastCheckedAt: "2026-12-18T00:00:00Z", lastCheckResult: "failed", lastError: "offline" };
    const withStatus = createApp(() => db, { getUpdateStatus: () => status });
    const body = await (await withStatus.request("/revision")).json();
    expect(body).toMatchObject({ cacheId: "2807", ...status });
  });

  it("answers 503 for data routes, but still health, before any data is loaded", async () => {
    const empty = createApp();
    expect((await empty.request("/health")).status).toBe(200);
    expect((await empty.request("/items/1")).status).toBe(503);
    expect((await empty.request("/revision")).status).toBe(200);
  });
});
