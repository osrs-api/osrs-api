import type { Item, NPC, Obj } from "@abextm/cache2/node";
import { encodePng } from "../png.js";
import type { GameTables } from "../tables.js";

type Fields = { id: number } & Record<string, unknown>;

const item = (fields: Fields): Item =>
  ({
    name: "Thing",
    examine: "An item.",
    isMembers: false,
    isTradeable: true,
    isGrandExchangable: true,
    isStackable: false,
    price: 10,
    weight: 0,
    inventoryOps: [null, "Wield", null, null, "Drop"],
    category: -1,
    params: new Map<number, string | number | bigint>(),
    noteTemplate: -1,
    noteLinkedItem: -1,
    placeholderTemplate: -1,
    placeholderLinkedItem: -1,
    stackVariantItems: [0, 0],
    stackVariantQuantities: [0, 0],
    ...fields,
  }) as unknown as Item;

const npc = (fields: Fields): NPC =>
  ({
    name: "Man",
    size: 1,
    combatLevel: 2,
    hitpoints: 7,
    attack: 1,
    strength: 1,
    defence: 1,
    ranged: 1,
    magic: 1,
    ops: new Map([[1, { text: "Attack" }]]),
    category: -1,
    isMinimapVisible: true,
    params: new Map<number, string | number | bigint>(),
    varbit: -1,
    varp: -1,
    multiChildren: [],
    oobChild: -1,
    ...fields,
  }) as unknown as NPC;

const object = (fields: Fields): Obj =>
  ({
    name: "Door",
    width: 1,
    length: 1,
    ops: new Map([[0, { text: "Open" }]]),
    blocksProjectile: true,
    category: -1,
    params: new Map<number, string | number | bigint>(),
    varbit: -1,
    varp: -1,
    multiChildren: [],
    oobChild: -1,
    ...fields,
  }) as unknown as Obj;

export const fixtureItems: Item[] = [
  item({ id: 4151, name: "Abyssal whip", isMembers: true, price: 120001, weight: 453, noteLinkedItem: 4152, placeholderLinkedItem: 14032 }),
  item({ id: 4152, name: "null", price: 1, isMembers: false, noteTemplate: 799, noteLinkedItem: 4151 }),
  item({ id: 14032, name: "null", price: 1, isMembers: false, placeholderTemplate: 14401, placeholderLinkedItem: 4151 }),
  item({ id: 995, name: "Coins", isStackable: true, stackVariantItems: [996, 0], stackVariantQuantities: [2, 0] }),
  item({ id: 996, name: "Coins", isStackable: true }),
  item({ id: 799, name: "null", price: 1, isStackable: true }),
  item({ id: 14401, name: "null", price: 1, isTradeable: false, isGrandExchangable: false }),
  item({ id: 7, name: "null" }),
  item({ id: 8, name: "100% Pure_wool" }),
];

export const fixtureNpcs: NPC[] = [
  npc({ id: 100, name: "null", varbit: 7, multiChildren: [-1, 200, 201], oobChild: 202 }),
  npc({ id: 200, name: "Goblin", combatLevel: 5, hitpoints: 12 }),
  npc({ id: 201, name: "Goblin champion", combatLevel: 40, hitpoints: 60 }),
  npc({ id: 202, name: "Goblin corpse" }),
  npc({ id: 300, name: "null" }),
];

export const fixtureObjects: Obj[] = [
  object({ id: 1, name: "null", varp: 3, multiChildren: [2] }),
  object({ id: 2, name: "Open door" }),
];

export const fixtureTables: GameTables = {
  mapRegions: [],
  objectLocations: [],
  guides: [
    { collection: "quests", id: 100, name: "Cook's Assistant", group: "quest", data: { id: 100, name: "Cook's Assistant", type: "quest" } },
    { collection: "spells", id: 3273, name: "Wind Strike", group: "standard", data: { id: 3273, name: "Wind Strike", spellbook: "standard" } },
    { collection: "skills", id: 0, name: "Attack", group: null, data: { id: 0, name: "Attack", spriteId: 197, unlocks: [{ level: 1 }] } },
    { collection: "slayer/masters", id: 1, name: "Turael", group: null, data: { id: 1, name: "Turael", assignments: [] } },
  ],
  dbtables: [
    { id: 0, name: "quest", rowCount: 2, columns: [{ index: 0, name: "displayname", types: ["string"], values: [] }] },
    { id: 5, name: "slayer_task", rowCount: 1, columns: [] },
  ],
  dbrows: [
    { id: 100, tableId: 0, name: "quest_cook", columns: [{ index: 0, name: "displayname", types: ["string"], values: [["Cook's Assistant"]] }] },
    { id: 101, tableId: 0, name: null, columns: [] },
    { id: 200, tableId: 5, name: "slayer_bats", columns: [{ index: 3, name: "requirement_stats", types: ["stat", "int"], values: [[8, 35], [4, 30]] }] },
  ],
  enums: [
    { id: 1, keyType: "int", valueType: "item", defaultValue: -1, entries: [[0, 4151], [1, 995]] },
    { id: 2, keyType: "int", valueType: "string", defaultValue: "", entries: [[0, "Attack"], [1, "Defence"], [5, "Prayer"]] },
    { id: 3, keyType: "item", valueType: "int", defaultValue: 0, entries: [] },
  ],
  structs: [
    { id: 10, params: { 1: "Regular", 2: 7 } },
    { id: 11, params: { 2: 9 } },
    { id: 12, params: {} },
  ],
  params: [
    { id: 1, type: "string", members: false, defaultValue: null },
    { id: 2, type: "int", members: true, defaultValue: 0 },
    { id: 3, type: "item", members: true, defaultValue: -1 },
  ],
  sprites: [
    { id: 0, name: "stats_icon,0", width: 2, height: 2, frames: [encodePng(2, 2, new Uint8Array([255, 0, 0, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0, 255, 0, 255]))] },
    { id: 1, name: "map_dot,0", width: 1, height: 1, frames: [encodePng(1, 1, new Uint8Array([9, 9, 9, 255])), encodePng(1, 1, new Uint8Array([0, 0, 0, 0]))] },
    { id: 2, name: null, width: 1, height: 1, frames: [encodePng(1, 1, new Uint8Array([1, 2, 3, 255]))] },
  ],
};
