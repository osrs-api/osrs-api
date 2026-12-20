import { beforeAll, describe, expect, it } from "vitest";
import { decodeCache, type DecodedCache } from "./decode.js";
import { PLACEMENT_BYTES } from "./maps.js";
import type { RelationType } from "./model.js";

const cacheDir = process.env.OSRS_CACHE_DIR;

const REVERSE: Record<RelationType, RelationType> = {
  noted_form: "unnoted_form",
  unnoted_form: "noted_form",
  placeholder: "placeholder_of",
  placeholder_of: "placeholder",
  stack_variant: "stack_variant_of",
  stack_variant_of: "stack_variant",
  transforms_to: "transforms_from",
  transforms_from: "transforms_to",
};

describe.skipIf(!cacheDir)("a real game cache (set OSRS_CACHE_DIR to run)", () => {
  let decoded: DecodedCache;
  const entity = (type: string, id: number) => decoded.entities.find((e) => e.type === type && e.id === id);

  beforeAll(async () => {
    decoded = await decodeCache(cacheDir!);
  }, 120_000);

  const guide = (collection: string, name: string) => decoded.tables.guides.find((g) => g.collection === collection && g.name === name)?.data;

  it("builds friendly views that match the game", () => {
    expect(guide("quests", "Animal Magnetism")).toMatchObject({ difficulty: "Intermediate", startLocation: "Draynor Village" });
    expect((guide("quests", "Animal Magnetism") as { xpRewards: unknown[] }).xpRewards).toContainEqual({ stat: { id: 12, name: "Crafting" }, xp: 1000 });
    expect(guide("spells", "Ice Barrage")).toMatchObject({ spellbook: "ancient", level: 94 });
    expect(guide("prayers", "Piety")).toMatchObject({ book: "standard", level: 70 });
    const masters = decoded.tables.guides.filter((g) => g.collection === "slayer/masters").map((g) => g.name);
    expect(masters).toEqual(expect.arrayContaining(["Turael", "Duradel", "Krystilia"]));
    expect((guide("skills", "Woodcutting") as { unlocks: unknown[] }).unlocks.length).toBeGreaterThan(0);
  });

  it("reads the internal names of items, NPCs and objects", () => {
    expect(entity("item", 11690)?.data.internalName).toBe("fake_mindrune");
    expect(entity("npc", 1)?.data.internalName).toBe("molanisk");
    expect(entity("object", 0)?.data.internalName).toBe("mcannonremains_multiloc");
  });

  it("only links entities that exist", () => {
    const ids = new Set(decoded.entities.map((e) => `${e.type}:${e.id}`));
    const dangling = decoded.relations.filter((r) => !ids.has(`${r.type}:${r.from}`) || !ids.has(`${r.type}:${r.to}`));
    expect(dangling).toEqual([]);
  });

  it("gives every relation a reverse", () => {
    const keys = new Set(decoded.relations.map((r) => `${r.type}|${r.relation}|${r.from}|${r.to}`));
    const unpaired = decoded.relations.filter((r) => !keys.has(`${r.type}|${REVERSE[r.relation]}|${r.to}|${r.from}`));
    expect(unpaired).toEqual([]);
  });

  it("names every noted and placeholder copy after its base item", () => {
    const unnamed = decoded.entities.filter(
      (e) => e.type === "item" && (e.kind === "noted" || e.kind === "placeholder") && e.name === null,
    );
    const baseIsUnnamed = (id: number) => decoded.relations.some(
      (r) => r.type === "item" && r.from === id && (r.relation === "unnoted_form" || r.relation === "placeholder_of")
        && entity("item", r.to)?.name === null,
    );
    expect(unnamed.filter((e) => !baseIsUnnamed(e.id))).toEqual([]);
  });

  it("gives every transform shell at least one child", () => {
    const parents = new Set(decoded.relations.filter((r) => r.relation === "transforms_to").map((r) => `${r.type}:${r.from}`));
    const childless = decoded.entities.filter((e) => e.kind === "shell" && !parents.has(`${e.type}:${e.id}`));
    expect(childless.map((e) => `${e.type}:${e.id}`)).toEqual([]);
  });

  it("treats the abyssal whip and its copies as one item with two copies", () => {
    expect(entity("item", 4151)).toMatchObject({ name: "Abyssal whip", kind: "item" });
    const copies = decoded.relations.filter((r) => r.type === "item" && r.from === 4151).map((r) => r.relation);
    expect(copies.sort()).toEqual(["noted_form", "placeholder"]);
  });

  it("decodes the game tables and keeps them consistent with each other", () => {
    const { enums, structs, params } = decoded.tables;
    expect(enums.length).toBeGreaterThan(2000);
    expect(structs.length).toBeGreaterThan(3000);
    expect(params.length).toBeGreaterThan(1000);
    const paramIds = new Set(params.map((p) => p.id));
    const undefinedParams = structs.flatMap((s) => Object.keys(s.params)).filter((id) => !paramIds.has(Number(id)));
    expect(undefinedParams).toEqual([]);
    const unsorted = enums.filter((e) => e.entries.some(([key], i) => i > 0 && key < e.entries[i - 1]![0]));
    expect(unsorted.map((e) => e.id)).toEqual([]);
  });

  it("types enums and params by name, with only a handful of unnamed types", () => {
    const { enums, params } = decoded.tables;
    const types = new Set([...enums.flatMap((e) => [e.keyType, e.valueType]), ...params.map((p) => p.type)]);
    expect(types).toContain("item");
    expect([...types].filter((t) => t.startsWith("unknown_")).length).toBeLessThan(5);
  });

  it("encodes every sprite frame as a PNG of the sprite's size, and names nearly all sprites", () => {
    const { sprites } = decoded.tables;
    expect(sprites.length).toBeGreaterThan(8000);
    const size = (png: Uint8Array) => [Buffer.from(png).readUInt32BE(16), Buffer.from(png).readUInt32BE(20)];
    const wrong = sprites.filter((s) => s.frames.length === 0 || s.frames.some((png) => size(png).join() !== [s.width, s.height].join()));
    expect(wrong.map((s) => s.id)).toEqual([]);
    expect(sprites.filter((s) => s.name === null).length).toBeLessThan(sprites.length / 100);
  });

  it("links coins to the stack-size variants that change their icon", () => {
    const variants = decoded.relations.filter((r) => r.from === 995 && r.relation === "stack_variant");
    expect(variants.length).toBeGreaterThan(5);
    expect(entity("item", variants[0]!.to)?.kind).toBe("stack_variant");
  });
});

describe.skipIf(!cacheDir)("the map of a real game cache", () => {
  it("places Lumbridge's region and indexes objects across the world", async () => {
    const { tables } = await decodeCache(cacheDir!);
    expect(tables.mapRegions.length).toBeGreaterThan(2500);
    expect(tables.mapRegions.find((r) => r.id === 12850)?.locationCount).toBeGreaterThan(1000);
    const placements = tables.objectLocations.reduce((sum, o) => sum + o.data.length / PLACEMENT_BYTES, 0);
    expect(placements).toBe(tables.mapRegions.reduce((sum, r) => sum + r.locationCount, 0));
  }, 120_000);
});
