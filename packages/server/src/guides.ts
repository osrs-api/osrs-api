import type { DbRowRecord, GameTables, Value } from "./tables.js";

/** Friendly views assembled from database tables and item params, with the cache's codes spelled out. */
export const GUIDE_COLLECTIONS = ["quests", "spells", "prayers", "skills", "slayer/masters", "slayer/tasks", "slayer/unlocks"] as const;
export type GuideCollection = (typeof GUIDE_COLLECTIONS)[number];

export interface GuideRecord {
  collection: GuideCollection;
  id: number;
  name: string;
  /** What the collection's own list filter matches: quest type, spellbook or prayer book. */
  group: string | null;
  data: Record<string, unknown>;
}

export interface GuideItem {
  id: number;
  name: string | null;
  params: ReadonlyMap<number, string | number | bigint>;
}

/** Enums the cache uses to name its own codes. */
const ENUM = { skillGuideSkills: 108, statNames: 680, difficulty: 2094, length: 2095, location: 2096, series: 2097, standardPrayers: 4956, ruinousPrayers: 4959 };
/** Item params that hold spell and prayer data. */
const SPELL = { spellbook: 336, sprite: 599, name: 601, description: 602, level: 604 };
const SPELL_ITEM_PAIRS = [[365, 366], [367, 368], [369, 370], [606, 607]] as const;
const PRAYER = { name: 1752, level: 1753, description: 1754, sprite: 1757 };
const SPELLBOOKS = ["standard", "ancient", "lunar", "arceuus"];
/** Row names that are not the master's name as the game spells it. */
const MASTER_SPELLING: Record<string, string> = { krystillia: "Krystilia" };

type Row = Record<string, Value[][]>;

export function buildGuides(tables: GameTables, items: GuideItem[]): GuideRecord[] {
  const enumEntries = new Map(tables.enums.map((e) => [e.id, new Map(e.entries)]));
  const label = (enumId: number, key: Value | undefined) => (key === undefined ? null : ((enumEntries.get(enumId)?.get(Number(key)) as string | undefined) ?? null));
  const itemNames = new Map(items.map((item) => [item.id, item.name]));
  const itemRef = (id: Value) => ({ id: Number(id), name: itemNames.get(Number(id)) ?? null });
  const stat = (id: Value) => ({ id: Number(id), name: label(ENUM.statNames, id) });

  const tableIds = new Map(tables.dbtables.map((table) => [table.name, table.id]));
  const rows = (tableName: string) => {
    const id = tableIds.get(tableName);
    return tables.dbrows
      .filter((row) => row.tableId === id)
      .map((row: DbRowRecord) => ({ id: row.id, rowName: row.name, col: Object.fromEntries(row.columns.map((c) => [c.name, c.values])) as Row }));
  };
  const one = (col: Row, column: string) => col[column]?.[0]?.[0];
  const text = (col: Row, column: string) => (one(col, column) as string | undefined) ?? null;
  const number = (col: Row, column: string) => (one(col, column) === undefined ? null : Number(one(col, column)));

  const guides: GuideRecord[] = [];
  const add = (collection: GuideCollection, id: number, name: string, group: string | null, data: Record<string, unknown>) =>
    guides.push({ collection, id, name, group, data: { id, name, ...data } });

  const quests = rows("quest");
  const questNames = new Map(quests.map((q) => [q.id, text(q.col, "displayname")]));
  for (const { id, col } of quests) {
    const name = text(col, "displayname");
    // Unreleased quests are listed as ".".
    if (!name || name === ".") continue;
    const type = number(col, "type") === 1 ? "miniquest" : "quest";
    const [day, month, year] = col.releasedate?.[0] ?? [];
    const statLevels = (column: string) => (col[column] ?? []).map(([statId, level]) => ({ stat: stat(statId!), level: Number(level) }));
    add("quests", id, name, type, {
      type,
      members: number(col, "members") === 1,
      difficulty: label(ENUM.difficulty, one(col, "difficulty")),
      length: label(ENUM.length, one(col, "length")),
      startLocation: label(ENUM.location, one(col, "location")),
      series: label(ENUM.series, one(col, "series")),
      questPoints: number(col, "questpoints_override"),
      releaseDate: year === undefined ? null : [year, month, day].map((part) => String(part).padStart(2, "0")).join("-"),
      startNpcId: number(col, "startnpc"),
      requiredStats: statLevels("requirement_stats"),
      recommendedStats: statLevels("recommended_stats"),
      requiredQuests: (col.requirement_quests ?? []).map(([questId]) => ({ id: Number(questId), name: questNames.get(Number(questId)) ?? null })),
      requiredQuestPoints: number(col, "requirement_questpoints"),
      requiredCombatLevel: number(col, "requirement_combat"),
      // The cache stores experience in tenths.
      xpRewards: (col.stat_xp_awarded ?? []).map(([statId, tenths]) => ({ stat: stat(statId!), xp: Number(tenths) / 10 })),
    });
  }

  const bookOfPrayer = new Map<number, string>();
  for (const [enumId, book] of [[ENUM.standardPrayers, "standard"], [ENUM.ruinousPrayers, "ruinous"]] as const) {
    for (const itemId of enumEntries.get(enumId)?.values() ?? []) bookOfPrayer.set(Number(itemId), book);
  }
  for (const item of items) {
    const param = (id: number) => {
      const found = item.params.get(id);
      return found === undefined ? undefined : typeof found === "bigint" ? found.toString() : found;
    };
    const orNull = (id: number) => param(id) ?? null;
    const spellbook = SPELLBOOKS[Number(param(SPELL.spellbook) ?? -1)];
    if (param(SPELL.name) !== undefined && spellbook) {
      add("spells", item.id, String(param(SPELL.name)), spellbook, {
        spellbook,
        level: orNull(SPELL.level),
        description: orNull(SPELL.description),
        spriteId: orNull(SPELL.sprite),
        items: SPELL_ITEM_PAIRS.flatMap(([itemParam, countParam]) => {
          const needed = param(itemParam);
          return needed === undefined || Number(needed) < 0 ? [] : [{ ...itemRef(needed), quantity: Number(param(countParam) ?? 1) }];
        }),
      });
    }
    if (param(PRAYER.name) !== undefined) {
      const book = bookOfPrayer.get(item.id) ?? null;
      add("prayers", item.id, String(param(PRAYER.name)), book, { book, level: orNull(PRAYER.level), description: orNull(PRAYER.description), spriteId: orNull(PRAYER.sprite) });
    }
  }

  const sections = new Map(rows("skill_guide_subsections").map(({ col }) => [`${number(col, "skill")}:${number(col, "id")}`, text(col, "header")]));
  const features = rows("skill_features");
  // The skill guide numbers skills differently from stats, so the two are matched by name.
  const guideIds = new Map([...(enumEntries.get(ENUM.skillGuideSkills) ?? [])].map(([id, name]) => [name, id]));
  for (const { col } of rows("hiscores_skill_info")) {
    const id = number(col, "skillid")!;
    const name = text(col, "skillname")!;
    const guideId = guideIds.get(name);
    const unlocks = features
      .flatMap(({ col: feature }) =>
        (feature.skill ?? [])
          .filter(([skill]) => skill === guideId)
          .map(([, level, section]) => ({
            // General information about the skill has no level.
            level: Number(level) < 0 ? null : Number(level),
            text: text(feature, "text"),
            section: sections.get(`${guideId}:${section}`) ?? null,
            members: number(feature, "membersonly") === 1,
            icon: one(feature, "icon") === undefined ? null : itemRef(one(feature, "icon")!),
          })),
      )
      .sort((a, b) => (a.level ?? 0) - (b.level ?? 0));
    add("skills", id, name, null, { spriteId: number(col, "skillicon"), unlocks });
  }

  const tasks = rows("slayer_task");
  const taskNames = new Map(tasks.map((task) => [task.id, text(task.col, "name_uppercase")]));
  const taskRef = (id: Value) => ({ id: Number(id), name: taskNames.get(Number(id)) ?? null });
  for (const { id, col } of tasks) {
    const name = text(col, "name_uppercase");
    if (!name) continue;
    add("slayer/tasks", id, name, null, {
      minCombatLevel: number(col, "min_comlevel"),
      requiredStats: (col.min_stat_requirement_all ?? []).map(([level, statId]) => ({ stat: stat(statId!), level: Number(level) })),
    });
  }

  const masters = new Map<number, { rowName: string; assignments: unknown[] }>();
  for (const { rowName, col } of rows("slayer_master_task")) {
    const masterId = number(col, "master_id");
    if (masterId === null) continue;
    const master = masters.get(masterId) ?? { rowName: rowName ?? "", assignments: [] };
    master.assignments.push({ task: taskRef(one(col, "task")!), weight: number(col, "weight"), minAmount: number(col, "min_amount"), maxAmount: number(col, "max_amount") });
    masters.set(masterId, master);
  }
  for (const [id, { rowName, assignments }] of masters) {
    // Each row is named `<master>_<task>`.
    const slug = rowName.split("_")[0]!;
    add("slayer/masters", id, MASTER_SPELLING[slug] ?? slug.charAt(0).toUpperCase() + slug.slice(1), null, { assignments });
  }

  for (const { id, col } of rows("slayer_unlock")) {
    const name = text(col, "name");
    if (!name) continue;
    add("slayer/unlocks", id, name, null, {
      description: text(col, "description"),
      cost: number(col, "cost"),
      icon: one(col, "icon") === undefined ? null : itemRef(one(col, "icon")!),
    });
  }
  return guides;
}
