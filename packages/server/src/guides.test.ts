import { describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { createDatabase, populate } from "./db.js";
import { buildGuides, type GuideItem } from "./guides.js";
import { EMPTY_TABLES, type DbColumn, type GameTables, type Value } from "./tables.js";
import { fixtureTables } from "./testing/fixtures.js";

const column = (name: string, ...values: Value[][]): DbColumn => ({ index: 0, name, types: [], values });
const tableNames = ["quest", "hiscores_skill_info", "skill_features", "skill_guide_subsections", "slayer_task", "slayer_master_task"];
const row = (table: string, id: number, columns: DbColumn[], name: string | null = null) => ({ id, tableId: tableNames.indexOf(table), name, columns });
const enumOf = (id: number, entries: [number, Value][]) => ({ id, keyType: "int", valueType: "int", defaultValue: 0, entries });

const tables: GameTables = {
  ...EMPTY_TABLES,
  enums: [enumOf(680, [[8, "Woodcutting"]]), enumOf(108, [[18, "Woodcutting"]]), enumOf(2094, [[0, "Novice"]]), enumOf(4956, [[0, 20803]])],
  dbtables: tableNames.map((name, id) => ({ id, name, rowCount: 0, columns: [] })),
  dbrows: [
    row("quest", 1, [column("displayname", ["First"]), column("difficulty", [0]), column("releasedate", [4, 1, 2001])]),
    row("quest", 2, [column("displayname", ["Second"]), column("requirement_quests", [1]), column("requirement_stats", [8, 35]), column("stat_xp_awarded", [8, 25000])]),
    row("quest", 3, [column("displayname", ["."])]),
    row("hiscores_skill_info", 10, [column("skillname", ["Woodcutting"]), column("skillid", [8])]),
    row("skill_guide_subsections", 20, [column("skill", [18]), column("id", [1]), column("header", ["Trees"])]),
    row("skill_features", 30, [column("text", ["Oak"]), column("skill", [18, 15, 1])]),
    row("skill_features", 31, [column("text", ["About"]), column("skill", [18, -1, 0]), column("icon", [554])]),
    row("slayer_task", 40, [column("name_uppercase", ["Bats"])]),
    row("slayer_master_task", 50, [column("master_id", [7]), column("task", [40]), column("weight", [8])], "krystillia_bats"),
  ],
};
const item = (id: number, params: [number, string | number][]): GuideItem => ({ id, name: `item ${id}`, params: new Map(params) });
const guides = buildGuides(tables, [
  item(554, []),
  item(3273, [[336, 0], [601, "Wind Strike"], [604, 1], [365, 554], [366, 1]]),
  item(20803, [[1752, "Thick Skin"], [1753, 1]]),
]);
const find = (collection: string, id: number) => guides.find((g) => g.collection === collection && g.id === id)?.data;

describe("buildGuides", () => {
  it("spells out quest codes, references and experience, and skips unreleased quests", () => {
    expect(find("quests", 1)).toMatchObject({ difficulty: "Novice", releaseDate: "2001-01-04" });
    expect(find("quests", 2)).toMatchObject({
      requiredQuests: [{ id: 1, name: "First" }],
      requiredStats: [{ stat: { id: 8, name: "Woodcutting" }, level: 35 }],
      xpRewards: [{ stat: { id: 8, name: "Woodcutting" }, xp: 2500 }],
    });
    expect(find("quests", 3)).toBeUndefined();
  });

  it("reads spells and prayers from item params", () => {
    expect(find("spells", 3273)).toMatchObject({ spellbook: "standard", items: [{ id: 554, name: "item 554", quantity: 1 }] });
    expect(find("prayers", 20803)).toMatchObject({ name: "Thick Skin", book: "standard", level: 1 });
  });

  it("matches a skill to its guide by name, and names slayer masters", () => {
    expect(find("skills", 8)).toMatchObject({ unlocks: [{ level: null, text: "About", icon: { id: 554, name: "item 554" } }, { level: 15, text: "Oak", section: "Trees" }] });
    expect(find("slayer/masters", 7)).toMatchObject({ name: "Krystilia", assignments: [{ task: { id: 40, name: "Bats" }, weight: 8 }] });
  });
});

describe("guide routes", () => {
  const db = createDatabase(":memory:");
  populate(db, [], [], { cacheId: "1" }, fixtureTables);
  const app = createApp(() => db);
  const get = async (path: string) => {
    const response = await app.request(path);
    return { status: response.status, body: (await response.json()) as Record<string, any> };
  };

  it("filters lists and leaves the big arrays to the detail", async () => {
    expect((await get("/spells?spellbook=standard")).body.total).toBe(1);
    expect((await get("/spells?spellbook=lunar")).body.total).toBe(0);
    expect((await get("/quests?q=cook")).body.total).toBe(1);
    expect((await get("/skills")).body.data).toEqual([{ id: 0, name: "Attack", spriteId: 197 }]);
    expect((await get("/skills/0")).body.unlocks).toEqual([{ level: 1 }]);
    expect((await get("/slayer/masters/1")).body.assignments).toEqual([]);
  });

  it("answers 404 and 400 like the other routes", async () => {
    expect((await get("/slayer/tasks/1")).status).toBe(404);
    expect((await get("/quests/x")).status).toBe(400);
    expect((await get("/prayers?limit=0")).status).toBe(400);
  });
});
