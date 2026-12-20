import { describe, expect, it } from "vitest";
import { buildEntities, optionTexts, paramsToObject } from "./decode.js";
import { fixtureItems, fixtureNpcs, fixtureObjects } from "./testing/fixtures.js";

describe("paramsToObject", () => {
  it("keeps numbers and strings and turns bigints into strings so they survive JSON", () => {
    expect(paramsToObject(new Map<number, string | number | bigint>([[10, 82], [1752, "Piety"], [3, 2n ** 60n]]))).toEqual({
      10: 82,
      1752: "Piety",
      3: "1152921504606846976",
    });
  });
});

describe("optionTexts", () => {
  it("returns the five option slots, with null for missing ones", () => {
    expect(optionTexts(new Map([[1, { text: "Attack" }]]))).toEqual([null, "Attack", null, null, null]);
  });
});

describe("buildEntities", () => {
  const { entities, relations } = buildEntities(fixtureItems, fixtureNpcs, fixtureObjects);
  const kindOf = (type: string, id: number) => entities.find((e) => e.type === type && e.id === id)?.kind;

  it("classifies every item, NPC and object", () => {
    expect(fixtureItems.map((i) => kindOf("item", i.id))).toEqual([
      "item", "noted", "placeholder", "item", "stack_variant", "unnamed", "unnamed", "unnamed", "item",
    ]);
    expect(fixtureNpcs.map((n) => kindOf("npc", n.id))).toEqual(["shell", "npc", "npc", "npc", "unnamed"]);
    expect(fixtureObjects.map((o) => kindOf("object", o.id))).toEqual(["shell", "object"]);
  });

  it("gives noted and placeholder copies their base item's identity, not the template's", () => {
    const whip = { name: "Abyssal whip", cost: 120001, members: true };
    for (const id of [4152, 14032]) {
      const copy = entities.find((e) => e.type === "item" && e.id === id);
      expect(copy).toMatchObject({ name: whip.name, data: { cost: whip.cost, members: whip.members } });
    }
  });

  it("takes stackability and trade rules from the templates: notes stack, placeholders never trade", () => {
    const noted = entities.find((e) => e.type === "item" && e.id === 4152);
    const placeholder = entities.find((e) => e.type === "item" && e.id === 14032);
    expect(noted?.data).toMatchObject({ stackable: true, tradeable: true });
    expect(placeholder?.data).toMatchObject({ stackable: false, tradeable: false, grandExchangeable: false });
  });

  it("stores nameless entities with a null name", () => {
    expect(entities.find((e) => e.type === "item" && e.id === 7)?.name).toBeNull();
  });

  it("collects relations from all three entity types", () => {
    expect(new Set(relations.map((r) => r.type))).toEqual(new Set(["item", "npc", "object"]));
  });
});

describe("internal names", () => {
  it("come from the gameval names, and are null where there is none", () => {
    const named = buildEntities(fixtureItems, fixtureNpcs, fixtureObjects, { item: new Map([[4151, { name: "abyssal_whip" }]]) });
    const internalName = (id: number) => named.entities.find((e) => e.type === "item" && e.id === id)?.data.internalName;
    expect(internalName(4151)).toBe("abyssal_whip");
    expect(internalName(995)).toBeNull();
  });
});
