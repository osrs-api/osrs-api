import type { Enum, Param, Struct } from "@abextm/cache2/node";
import { describe, expect, it } from "vitest";
import { buildTables, typeName } from "./tables.js";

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
    const { enums } = buildTables([enumDefinition({ id: 7, valueTypeChar: 111, defaultValue: -1, map: new Map([[5, 995], [1, 4151]]) })], [], []);
    expect(enums).toEqual([{ id: 7, keyType: "int", valueType: "item", defaultValue: -1, entries: [[1, 4151], [5, 995]] }]);
  });

  it("writes 64-bit values as strings so JSON can carry them", () => {
    const { enums, structs } = buildTables(
      [enumDefinition({ map: new Map([[0, 2n ** 60n]]) })],
      [structDefinition({ params: new Map([[3, 2n ** 62n]]) })],
      [],
    );
    expect(enums[0]!.entries).toEqual([[0, "1152921504606846976"]]);
    expect(structs[0]!.params).toEqual({ 3: "4611686018427387904" });
  });

  it("keeps struct params keyed by param id", () => {
    const { structs } = buildTables([], [structDefinition({ id: 4, params: new Map<number, string | number>([[506, "Regular"], [985, 1]]) })], []);
    expect(structs).toEqual([{ id: 4, params: { 506: "Regular", 985: 1 } }]);
  });

  it("takes a param's default from the field that matches its type", () => {
    const { params } = buildTables([], [], [
      paramDefinition({ id: 1, typeChar: 115, defaultString: "none", defaultInt: 0 }),
      paramDefinition({ id: 2, typeChar: 115, defaultString: null }),
      paramDefinition({ id: 3, typeChar: 105, defaultInt: 9, defaultString: "ignored" }),
      paramDefinition({ id: 4, typeChar: 111, isMembers: true, defaultInt: -1 }),
    ]);
    expect(params.map((p) => [p.id, p.type, p.members, p.defaultValue])).toEqual([
      [1, "string", false, "none"],
      [2, "string", false, null],
      [3, "int", false, 9],
      [4, "item", true, -1],
    ]);
  });
});
