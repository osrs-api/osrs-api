import { Enum, Param, ScriptVarType, Sprites, Struct } from "@abextm/cache2/node";
import { encodePng } from "./png.js";

// The decoder paints sprites into the browser's ImageData, which Node lacks; only its fields are read.
globalThis.ImageData ??= class { constructor(readonly data: Uint8ClampedArray, readonly width: number, readonly height: number) {} } as unknown as typeof ImageData;

/** Strings and numbers as the cache stores them; 64-bit values are written as strings so JSON can carry them. */
export type Value = string | number;

export interface EnumRecord {
  id: number;
  keyType: string;
  valueType: string;
  defaultValue: Value;
  entries: [key: number, value: Value][];
}

export interface StructRecord {
  id: number;
  params: Record<number, Value>;
}

export interface ParamRecord {
  id: number;
  type: string;
  members: boolean;
  defaultValue: Value | null;
}

export interface SpriteRecord {
  id: number;
  name: string | null;
  width: number;
  height: number;
  /** One PNG per frame, each the full width and height with transparent padding. */
  frames: Uint8Array[];
}

export interface GameTables {
  enums: EnumRecord[];
  structs: StructRecord[];
  params: ParamRecord[];
  sprites: SpriteRecord[];
}

export const EMPTY_TABLES: GameTables = { enums: [], structs: [], params: [], sprites: [] };

/** The decoder knows most type characters by name; a few it has never seen come out as `unknown_<code>`. */
export function typeName(typeChar: number): string {
  return ScriptVarType.forChar(typeChar as never)?.name ?? `unknown_${typeChar}`;
}

const toValue = (value: string | number | bigint): Value => (typeof value === "bigint" ? value.toString() : value);

export function buildTables(enums: Enum[], structs: Struct[], params: Param[], sprites: Sprites[], spriteNames: ReadonlyMap<number, string>): GameTables {
  return {
    enums: enums.map((definition) => ({
      id: definition.id,
      keyType: typeName(definition.keyTypeChar),
      valueType: typeName(definition.valueTypeChar),
      defaultValue: toValue(definition.defaultValue),
      entries: [...definition.map].sort(([a], [b]) => a - b).map(([key, value]) => [key, toValue(value)]),
    })),
    structs: structs.map((definition) => ({
      id: definition.id,
      params: Object.fromEntries([...definition.params].map(([id, value]) => [id, toValue(value)])),
    })),
    params: params.map((definition) => {
      const type = typeName(definition.typeChar);
      return { id: definition.id, type, members: definition.isMembers, defaultValue: type === "string" ? definition.defaultString : definition.defaultInt };
    }),
    sprites: sprites.map((group) => ({
      id: group.id,
      name: spriteNames.get(group.id) ?? null,
      width: group.width,
      height: group.height,
      frames: group.sprites.map((frame) => encodePng(group.width, group.height, frame.asImageData(true).data)),
    })),
  };
}
