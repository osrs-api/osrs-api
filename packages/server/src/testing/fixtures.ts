import type { Item, NPC, Obj } from "@abextm/cache2/node";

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
