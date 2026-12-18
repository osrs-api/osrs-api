import { describe, expect, expectTypeOf, it } from "vitest";
import { createApp } from "@osrs-api/server/src/app.js";
import { buildEntities } from "@osrs-api/server/src/decode.js";
import { createDatabase, populate } from "@osrs-api/server/src/db.js";
import { fixtureItems, fixtureNpcs, fixtureObjects, fixtureTables } from "@osrs-api/server/src/testing/fixtures.js";
import { createOsrsApi, OsrsApiError, type EnumDetail, type ItemDetail, type NpcDetail, type Param, type Relation, type Sprite, type StructDetail } from "./index.js";

const db = createDatabase(":memory:");
const { entities, relations } = buildEntities(fixtureItems, fixtureNpcs, fixtureObjects);
populate(db, entities, relations, { cacheId: "2807", build: "243" }, fixtureTables);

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

  it("reads enums, with typed keys and values", async () => {
    const enums = await api.enums.list({ keyType: "int" });
    expect(enums.data.map((e) => [e.id, e.valueType, e.size])).toEqual([[1, "item", 2], [2, "string", 3]]);
    const skills = await api.enums.get(2);
    expect(skills.entries).toEqual([{ key: 0, value: "Attack" }, { key: 1, value: "Defence" }, { key: 5, value: "Prayer" }]);
    expectTypeOf(skills).toEqualTypeOf<EnumDetail>();
    expectTypeOf(skills.entries[0]!.value).toEqualTypeOf<string | number>();
  });

  it("reads structs and params, and finds structs by param", async () => {
    expect((await api.structs.list({ param: 2 })).data.map((s) => s.id)).toEqual([10, 11]);
    const struct = await api.structs.get(10);
    expect(struct.params).toEqual([{ id: 1, type: "string", value: "Regular" }, { id: 2, type: "int", value: 7 }]);
    expect(await api.params.get(2)).toEqual({ id: 2, type: "int", members: true, defaultValue: 0 });
    expect((await api.params.list({ type: "item" })).data).toHaveLength(1);
    expectTypeOf(struct).toEqualTypeOf<StructDetail>();
    expectTypeOf(await api.params.get(1)).toEqualTypeOf<Param>();
  });

  it("reads sprites and fetches the exact image the server stored", async () => {
    expect((await api.sprites.list({ q: "icon" })).data).toEqual([{ id: 0, name: "stats_icon,0", width: 2, height: 2, frames: 1 }]);
    const sprite = await api.sprites.get(1);
    expect(sprite).toEqual({ id: 1, name: "map_dot,0", width: 1, height: 1, frames: 2 });
    expectTypeOf(sprite).toEqualTypeOf<Sprite>();
    const png = new Uint8Array(await (await api.sprites.png(1, 1)).arrayBuffer());
    expect([...png]).toEqual([...fixtureTables.sprites[1]!.frames[1]!]);
    await expect(api.sprites.png(1, 9)).rejects.toMatchObject({ status: 404 });
  });

  it("reads database tables and their rows", async () => {
    expect((await api.dbtables.list({ name: "quest" })).data).toEqual([{ id: 0, name: "quest", rowCount: 2 }]);
    expect((await api.dbtables.get(0)).columns).toHaveLength(1);
    expect((await api.dbrows.list({ table: 5 })).data.map((row) => row.id)).toEqual([200]);
    expect((await api.dbrows.get(200)).columns[0]!.values).toEqual([[8, 35], [4, 30]]);
  });

  it("reads the friendly views", async () => {
    expect((await api.quests.list({ type: "quest" })).total).toBe(1);
    expect((await api.spells.get(3273)).name).toBe("Wind Strike");
    expect((await api.prayers.list()).total).toBe(0);
    expect((await api.skills.get(0)).unlocks).toHaveLength(1);
    expect((await api.slayer.masters.get(1)).name).toBe("Turael");
    await expect(api.slayer.tasks.get(1)).rejects.toMatchObject({ status: 404 });
    expect((await api.slayer.unlocks.list()).data).toEqual([]);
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
    // @ts-expect-error `param` is a number
    const wrongParam = () => api.structs.list({ param: "506" });
    // @ts-expect-error frames are numbers
    const wrongFrame = () => api.sprites.png(1, "0");
    expect([wrongId, wrongLimit, wrongFilter, wrongParam, wrongFrame]).toHaveLength(5);
  });
});
