import { describe, expect, expectTypeOf, it } from "vitest";
import { createApp } from "@osrs-api/server/src/app.js";
import { buildEntities } from "@osrs-api/server/src/decode.js";
import { createDatabase, populate } from "@osrs-api/server/src/db.js";
import { fixtureItems, fixtureNpcs, fixtureObjects } from "@osrs-api/server/src/testing/fixtures.js";
import { createOsrsApi, OsrsApiError, type ItemDetail, type NpcDetail, type Relation } from "./index.js";

const db = createDatabase(":memory:");
const { entities, relations } = buildEntities(fixtureItems, fixtureNpcs, fixtureObjects);
populate(db, entities, relations, { cacheId: "2807", build: "243" });

function apiFor(options: { apiKeys?: string[]; apiKey?: string } = {}) {
  const app = createApp(() => db, { apiKeys: options.apiKeys });
  return createOsrsApi({ baseUrl: "http://localhost", apiKey: options.apiKey, fetch: (request) => Promise.resolve(app.fetch(request)) });
}

describe("the client against the real server code", () => {
  const api = apiFor();

  it("lists and filters items", async () => {
    const page = await api.items.list({ name: "abyssal whip", kind: "all" });
    expect(page.data.map((item) => [item.id, item.kind])).toEqual([[4151, "item"], [4152, "noted"], [14032, "placeholder"]]);
    expect(page).toMatchObject({ total: 3, limit: 50, offset: 0 });
  });

  it("returns an item with the relations that link its noted copy", async () => {
    const whip = await api.items.get(4151);
    expect(whip).toMatchObject({ id: 4151, name: "Abyssal whip", members: true, cost: 120001 });
    expect(whip.relations.map((r) => [r.relation, r.id])).toEqual([["noted_form", 4152], ["placeholder", 14032]]);
  });

  it("returns transform conditions for NPC shells and objects", async () => {
    const shell = await api.npcs.get(100);
    expect(shell.kind).toBe("shell");
    expect(shell.relations.find((r) => r.id === 201)?.condition).toEqual({ varbit: 7, value: 2 });
    expect((await api.objects.get(1)).relations[0]?.condition).toEqual({ varp: 3, value: 0 });
  });

  it("lists npcs and objects", async () => {
    expect((await api.npcs.list({ q: "goblin" })).total).toBe(3);
    expect((await api.objects.list()).data.map((o) => o.id)).toEqual([2]);
  });

  it("reports the revision", async () => {
    expect(await api.revision()).toMatchObject({ cacheId: "2807", build: "243" });
  });

  it("throws OsrsApiError for a missing id and a bad query", async () => {
    await expect(api.items.get(999999)).rejects.toMatchObject({ status: 404, message: "No item with id 999999" });
    await expect(api.items.list({ limit: 0 })).rejects.toBeInstanceOf(OsrsApiError);
  });

  it("works with an API key, and says 401 without one", async () => {
    expect((await apiFor({ apiKeys: ["k"], apiKey: "k" }).items.get(4151)).id).toBe(4151);
    await expect(apiFor({ apiKeys: ["k"] }).items.get(4151)).rejects.toMatchObject({ status: 401 });
  });

  it("gives callers typed results", async () => {
    const whip = await api.items.get(4151);
    expectTypeOf(whip).toEqualTypeOf<ItemDetail>();
    expectTypeOf(whip.relations[0]).toEqualTypeOf<Relation | undefined>();
    expectTypeOf(whip.cost).toBeNumber();
    expectTypeOf(whip.examine).toEqualTypeOf<string | null>();
    expectTypeOf((await api.npcs.get(200)).hitpoints).toBeNumber();
    expectTypeOf<NpcDetail["kind"]>().toBeString();
  });

  it("rejects wrong usage at compile time", () => {
    // @ts-expect-error ids are numbers
    const wrongId = () => api.items.get("4151");
    // @ts-expect-error `limit` is a number
    const wrongLimit = () => api.items.list({ limit: "5" });
    // @ts-expect-error there is no such filter
    const wrongFilter = () => api.items.list({ colour: "red" });
    expect([wrongId, wrongLimit, wrongFilter]).toHaveLength(3);
  });
});
