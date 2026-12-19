import type { Enum, Param, Sprites, Struct } from "@abextm/cache2/node";
import { describe, expect, it } from "vitest";
import { inflateSync } from "node:zlib";
import { buildDbTables, buildTables, typeName } from "./tables.js";

const enumDefinition = (fields: object) =>
  ({ id: 1, keyTypeChar: 105, valueTypeChar: 115, defaultValue: "", map: new Map(), ...fields }) as unknown as Enum;
const paramDefinition = (fields: object) =>
  ({ id: 1, typeChar: 105, isMembers: false, defaultInt: 0, defaultString: null, ...fields }) as unknown as Param;
const structDefinition = (fields: object) => ({ id: 1, params: new Map(), ...fields }) as unknown as Struct;

describe("typeName", () => {
  it("names the characters the decoder knows and marks the rest", () => {
    expect([105, 115, 111, 103, 74, 100].map(typeName)).toEqual(["int", "string", "item", "enum", "struct", "sprite"]);
    expect(typeName(96)).toBe("unknown_96");
  });
});

describe("buildTables", () => {
  it("orders enum entries by key and names the types", () => {
    const { enums } = buildTables([enumDefinition({ id: 7, valueTypeChar: 111, defaultValue: -1, map: new Map([[5, 995], [1, 4151]]) })], [], [], [], new Map());
    expect(enums).toEqual([{ id: 7, keyType: "int", valueType: "item", defaultValue: -1, entries: [[1, 4151], [5, 995]] }]);
  });

  it("writes 64-bit values as strings so JSON can carry them", () => {
    const { enums, structs } = buildTables(
      [enumDefinition({ map: new Map([[0, 2n ** 60n]]) })],
      [structDefinition({ params: new Map([[3, 2n ** 62n]]) })],
      [],
      [],
      new Map(),
    );
    expect(enums[0]!.entries).toEqual([[0, "1152921504606846976"]]);
    expect(structs[0]!.params).toEqual({ 3: "4611686018427387904" });
  });

  it("keeps struct params keyed by param id", () => {
    const { structs } = buildTables([], [structDefinition({ id: 4, params: new Map<number, string | number>([[506, "Regular"], [985, 1]]) })], [], [], new Map());
    expect(structs).toEqual([{ id: 4, params: { 506: "Regular", 985: 1 } }]);
  });

  it("takes a param's default from the field that matches its type", () => {
    const { params } = buildTables([], [], [
      paramDefinition({ id: 1, typeChar: 115, defaultString: "none", defaultInt: 0 }),
      paramDefinition({ id: 2, typeChar: 115, defaultString: null }),
      paramDefinition({ id: 3, typeChar: 105, defaultInt: 9, defaultString: "ignored" }),
      paramDefinition({ id: 4, typeChar: 111, isMembers: true, defaultInt: -1 }),
    ], [], new Map());
    expect(params.map((p) => [p.id, p.type, p.members, p.defaultValue])).toEqual([
      [1, "string", false, "none"],
      [2, "string", false, null],
      [3, "int", false, 9],
      [4, "item", true, -1],
    ]);
  });
});

describe("buildTables sprites", () => {
  const frame = (pixels: number[]) => ({ asImageData: () => ({ data: new Uint8ClampedArray(pixels) }) });
  const group = (fields: object) => ({ id: 1, width: 2, height: 1, sprites: [], ...fields }) as unknown as Sprites;

  it("makes one full-canvas PNG per frame and names the group from the gameval table", () => {
    const { sprites } = buildTables([], [], [], [group({ id: 9, sprites: [frame([1, 2, 3, 255, 0, 0, 0, 0]), frame([0, 0, 0, 0, 0, 0, 0, 0])] })], new Map([[9, "stats_icon,0"]]));
    expect(sprites).toHaveLength(1);
    expect(sprites[0]).toMatchObject({ id: 9, name: "stats_icon,0", width: 2, height: 1 });
    expect(sprites[0]!.frames).toHaveLength(2);
    const png = Buffer.from(sprites[0]!.frames[0]!);
    expect(png.subarray(1, 4).toString("ascii")).toBe("PNG");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([2, 1]);
    const idatLength = png.readUInt32BE(33);
    expect([...inflateSync(png.subarray(41, 41 + idatLength))]).toEqual([0, 1, 2, 3, 255, 0, 0, 0, 0]);
  });

  it("leaves the name empty when the cache has none", () => {
    const { sprites } = buildTables([], [], [], [group({ id: 5, sprites: [frame(new Array(8).fill(0))] })], new Map());
    expect(sprites[0]!.name).toBeNull();
  });
});

describe("buildDbTables", () => {
  it("names columns, groups values into tuples and counts rows", () => {
    const table = { id: 0, types: [[0], undefined, [0, 0]], defaultValues: [] };
    const row = { id: 7, table: 0, types: [undefined, undefined, [0, 0]], values: [undefined, undefined, [8, 35, 4, 30]] };
    const names = new Map([[0, { name: "quest", files: new Map([[2, "requirement_stats"]]) }]]);
    const { dbtables, dbrows } = buildDbTables([table] as never, [row] as never, names, new Map());
    expect(dbtables[0]).toMatchObject({ name: "quest", rowCount: 1 });
    expect(dbtables[0]!.columns.map((column) => column.index)).toEqual([0, 2]);
    expect(dbrows[0]!.columns).toEqual([{ index: 2, name: "requirement_stats", types: ["int", "int"], values: [[8, 35], [4, 30]] }]);
  });
});
