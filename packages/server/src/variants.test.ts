import { describe, expect, it } from "vitest";
import {
  classifyItems,
  classifyTransformable,
  cleanName,
  itemRelations,
  transformRelations,
  type ItemLinks,
  type TransformLinks,
} from "./variants.js";

const item = (overrides: Partial<ItemLinks> & { id: number }): ItemLinks => ({
  name: "Thing",
  noteTemplate: -1,
  noteLinkedItem: -1,
  placeholderTemplate: -1,
  placeholderLinkedItem: -1,
  stackVariantItems: [0, 0],
  stackVariantQuantities: [0, 0],
  ...overrides,
});

const shell = (overrides: Partial<TransformLinks> & { id: number }): TransformLinks => ({
  name: null,
  varbit: -1,
  varp: -1,
  multiChildren: [],
  oobChild: -1,
  ...overrides,
});

describe("cleanName", () => {
  it("treats the cache's nameless markers as null", () => {
    expect(cleanName("null")).toBeNull();
    expect(cleanName("Null")).toBeNull();
    expect(cleanName("")).toBeNull();
    expect(cleanName(null)).toBeNull();
    expect(cleanName("Abyssal whip")).toBe("Abyssal whip");
  });
});

describe("classifyItems", () => {
  it("separates real items from noted, placeholder, stack-variant and nameless copies", () => {
    const kinds = classifyItems([
      item({ id: 1, name: "Whip", noteLinkedItem: 2, placeholderLinkedItem: 3 }),
      item({ id: 2, name: "Whip", noteTemplate: 799, noteLinkedItem: 1 }),
      item({ id: 3, name: "Whip", placeholderTemplate: 14401, placeholderLinkedItem: 1 }),
      item({ id: 995, name: "Coins", stackVariantItems: [996, 0], stackVariantQuantities: [2, 0] }),
      item({ id: 996, name: "Coins" }),
      item({ id: 5, name: "null" }),
    ]);
    expect([...kinds]).toEqual([
      [1, "item"],
      [2, "noted"],
      [3, "placeholder"],
      [995, "item"],
      [996, "stack_variant"],
      [5, "unnamed"],
    ]);
  });

  it("calls a nameless noted copy noted, not unnamed", () => {
    const kinds = classifyItems([item({ id: 9, name: "null", noteTemplate: 799, noteLinkedItem: 8 })]);
    expect(kinds.get(9)).toBe("noted");
  });
});

describe("itemRelations", () => {
  it("links a base item and its noted and placeholder copies in both directions", () => {
    const relations = itemRelations([
      item({ id: 1, noteLinkedItem: 2, placeholderLinkedItem: 3 }),
      item({ id: 2, noteTemplate: 799, noteLinkedItem: 1 }),
      item({ id: 3, placeholderTemplate: 14401, placeholderLinkedItem: 1 }),
    ]);
    expect(relations).toEqual([
      { type: "item", from: 1, relation: "noted_form", to: 2 },
      { type: "item", from: 1, relation: "placeholder", to: 3 },
      { type: "item", from: 2, relation: "unnoted_form", to: 1 },
      { type: "item", from: 3, relation: "placeholder_of", to: 1 },
    ]);
  });

  it("records the stack size each variant starts at, and the way back", () => {
    const relations = itemRelations([
      item({ id: 995, stackVariantItems: [996, 997, 0], stackVariantQuantities: [2, 3, 0] }),
    ]);
    expect(relations).toEqual([
      { type: "item", from: 995, relation: "stack_variant", to: 996, condition: { minQuantity: 2 } },
      { type: "item", from: 996, relation: "stack_variant_of", to: 995, condition: { minQuantity: 2 } },
      { type: "item", from: 995, relation: "stack_variant", to: 997, condition: { minQuantity: 3 } },
      { type: "item", from: 997, relation: "stack_variant_of", to: 995, condition: { minQuantity: 3 } },
    ]);
  });
});

describe("transformRelations", () => {
  it("maps each varbit value to its child, skips empty slots and adds the way back", () => {
    const relations = transformRelations("npc", [shell({ id: 100, varbit: 7, multiChildren: [-1, 200, 201] })]);
    expect(relations).toEqual([
      { type: "npc", from: 100, relation: "transforms_to", to: 200, condition: { varbit: 7, value: 1 } },
      { type: "npc", from: 200, relation: "transforms_from", to: 100, condition: { varbit: 7, value: 1 } },
      { type: "npc", from: 100, relation: "transforms_to", to: 201, condition: { varbit: 7, value: 2 } },
      { type: "npc", from: 201, relation: "transforms_from", to: 100, condition: { varbit: 7, value: 2 } },
    ]);
  });

  it("uses the varp when there is no varbit, and marks the out-of-range child", () => {
    const relations = transformRelations("object", [shell({ id: 1, varp: 9, multiChildren: [5], oobChild: 6 })]);
    expect(relations.filter((r) => r.relation === "transforms_to")).toEqual([
      { type: "object", from: 1, relation: "transforms_to", to: 5, condition: { varp: 9, value: 0 } },
      { type: "object", from: 1, relation: "transforms_to", to: 6, condition: { varp: 9, otherwise: true } },
    ]);
  });

  it("ignores entities without children or without a controlling variable", () => {
    expect(transformRelations("npc", [shell({ id: 1 }), shell({ id: 2, multiChildren: [3] })])).toEqual([]);
  });
});

describe("classifyTransformable", () => {
  it("makes a nameless transformer a shell rather than junk", () => {
    expect(classifyTransformable(shell({ id: 1, varbit: 2, multiChildren: [3] }), "npc")).toBe("shell");
  });

  it("separates nameless entities from named ones", () => {
    expect(classifyTransformable(shell({ id: 1 }), "npc")).toBe("unnamed");
    expect(classifyTransformable(shell({ id: 1, name: "Man" }), "npc")).toBe("npc");
    expect(classifyTransformable(shell({ id: 1, name: "Door" }), "object")).toBe("object");
  });
});
