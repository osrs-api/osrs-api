import type { MapData } from "./maps.js";
import { DBRow, DBTable, Enum, Param, ScriptVarType, Sprites, Struct } from "@abextm/cache2/node";
import type { GuideRecord } from "./guides.js";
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

/** A column's values come in tuples shaped like `types`: a `[stat, int]` column is `[[8, 35], [4, 30]]`. */
export interface DbColumn {
  index: number;
  name: string | null;
  types: string[];
  values: Value[][];
}

export interface DbTableRecord {
  id: number;
  name: string | null;
  rowCount: number;
  /** `values` here are the defaults for rows that leave the column unset. */
  columns: DbColumn[];
}

export interface DbRowRecord {
  id: number;
  tableId: number;
  name: string | null;
  columns: DbColumn[];
}

export interface GameTables extends MapData {
  guides: GuideRecord[];
  dbtables: DbTableRecord[];
  dbrows: DbRowRecord[];
  enums: EnumRecord[];
  structs: StructRecord[];
  params: ParamRecord[];
  sprites: SpriteRecord[];
}

export const EMPTY_TABLES: GameTables = { enums: [], structs: [], params: [], sprites: [], dbtables: [], dbrows: [], guides: [], mapRegions: [], objectLocations: [] };

/** The decoder knows most type characters by name; a few it has never seen come out as `unknown_<code>`. */
export function typeName(typeChar: number): string {
  return ScriptVarType.forChar(typeChar as never)?.name ?? `unknown_${typeChar}`;
}

const toValue = (value: string | number | bigint): Value => (typeof value === "bigint" ? value.toString() : value);

export function buildTables(enums: Enum[], structs: Struct[], params: Param[], sprites: Sprites[], spriteNames: ReadonlyMap<number, string>): Omit<GameTables, "dbtables" | "dbrows" | "guides" | keyof MapData> {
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

/** A gameval entry names a table or row, and for a table also its columns by index. */
export type DbNames = ReadonlyMap<number, { name: string; files?: ReadonlyMap<number, string> | undefined }>;

type DbValues = readonly (readonly (string | number | bigint | undefined)[] | undefined)[];

function dbColumns(types: readonly (readonly (number | undefined)[] | undefined)[], values: DbValues, names: ReadonlyMap<number, string> | undefined): DbColumn[] {
  return types.flatMap((ids, index) => {
    if (!ids) return [];
    const flat = (values[index] ?? []).map((value) => toValue(value!));
    const tuples = Array.from({ length: ids.length > 0 ? flat.length / ids.length : 0 }, (_, i) => flat.slice(i * ids.length, (i + 1) * ids.length));
    const typeNames = ids.map((id) => ScriptVarType.forID(id as never)?.name ?? `unknown_${id}`);
    return [{ index, name: names?.get(index) ?? null, types: typeNames, values: tuples }];
  });
}

export function buildDbTables(tables: DBTable[], rows: DBRow[], tableNames: DbNames, rowNames: DbNames): Pick<GameTables, "dbtables" | "dbrows"> {
  const rowCounts = new Map<number, number>();
  for (const row of rows) rowCounts.set(row.table, (rowCounts.get(row.table) ?? 0) + 1);
  return {
    dbtables: tables.map((table) => ({
      id: table.id,
      name: tableNames.get(table.id)?.name ?? null,
      rowCount: rowCounts.get(table.id) ?? 0,
      columns: dbColumns(table.types, table.defaultValues, tableNames.get(table.id)?.files),
    })),
    dbrows: rows.map((row) => ({
      id: row.id,
      tableId: row.table,
      name: rowNames.get(row.id)?.name ?? null,
      columns: dbColumns(row.types, row.values, tableNames.get(row.table)?.files),
    })),
  };
}
