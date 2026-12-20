import type { DatabaseSync } from "node:sqlite";
import type { GuideCollection } from "./guides.js";
import { PLACEMENT_BYTES, regionPosition } from "./maps.js";
import type { DbColumn, DbRowRecord, DbTableRecord, GameTables, Value } from "./tables.js";

export const TABLES_SCHEMA = `
  CREATE TABLE enums (
    id INTEGER PRIMARY KEY,
    key_type TEXT NOT NULL,
    value_type TEXT NOT NULL,
    default_value TEXT NOT NULL,
    size INTEGER NOT NULL,
    entries TEXT NOT NULL
  );
  CREATE INDEX enums_types ON enums (key_type, value_type);
  CREATE TABLE structs (
    id INTEGER PRIMARY KEY,
    param_count INTEGER NOT NULL,
    params TEXT NOT NULL
  );
  CREATE TABLE params (
    id INTEGER PRIMARY KEY,
    type TEXT NOT NULL,
    members INTEGER NOT NULL,
    default_value TEXT NOT NULL
  );
  CREATE TABLE sprites (
    id INTEGER PRIMARY KEY,
    name TEXT,
    width INTEGER NOT NULL,
    height INTEGER NOT NULL,
    frames INTEGER NOT NULL
  );
  CREATE INDEX sprites_name ON sprites (name COLLATE NOCASE);
  CREATE TABLE sprite_frames (
    sprite_id INTEGER NOT NULL,
    frame INTEGER NOT NULL,
    png BLOB NOT NULL,
    PRIMARY KEY (sprite_id, frame)
  ) WITHOUT ROWID;
  CREATE TABLE dbtables (
    id INTEGER PRIMARY KEY,
    name TEXT,
    row_count INTEGER NOT NULL,
    columns TEXT NOT NULL
  );
  CREATE INDEX dbtables_name ON dbtables (name COLLATE NOCASE);
  CREATE TABLE dbrows (
    id INTEGER PRIMARY KEY,
    table_id INTEGER NOT NULL,
    name TEXT,
    columns TEXT NOT NULL
  );
  CREATE INDEX dbrows_table ON dbrows (table_id);
  CREATE INDEX dbrows_name ON dbrows (name COLLATE NOCASE);
  CREATE TABLE guides (
    collection TEXT NOT NULL,
    id INTEGER NOT NULL,
    name TEXT NOT NULL,
    grp TEXT,
    data TEXT NOT NULL,
    PRIMARY KEY (collection, id)
  ) WITHOUT ROWID;
  CREATE TABLE map_regions (
    id INTEGER PRIMARY KEY,
    location_count INTEGER NOT NULL,
    terrain BLOB NOT NULL,
    locations BLOB NOT NULL
  );
  CREATE TABLE object_locations (
    object_id INTEGER PRIMARY KEY,
    data BLOB NOT NULL
  );
`;

export function insertTables(db: DatabaseSync, tables: GameTables): void {
  const insertRegion = db.prepare("INSERT INTO map_regions (id, location_count, terrain, locations) VALUES (?, ?, ?, ?)");
  for (const r of tables.mapRegions) insertRegion.run(r.id, r.locationCount, r.terrain, r.locations);
  const insertPlacements = db.prepare("INSERT INTO object_locations (object_id, data) VALUES (?, ?)");
  for (const p of tables.objectLocations) insertPlacements.run(p.objectId, p.data);
  const insertEnum = db.prepare("INSERT INTO enums (id, key_type, value_type, default_value, size, entries) VALUES (?, ?, ?, ?, ?, ?)");
  const insertStruct = db.prepare("INSERT INTO structs (id, param_count, params) VALUES (?, ?, ?)");
  const insertParam = db.prepare("INSERT INTO params (id, type, members, default_value) VALUES (?, ?, ?, ?)");
  for (const e of tables.enums) {
    insertEnum.run(e.id, e.keyType, e.valueType, JSON.stringify(e.defaultValue), e.entries.length, JSON.stringify(e.entries));
  }
  for (const s of tables.structs) insertStruct.run(s.id, Object.keys(s.params).length, JSON.stringify(s.params));
  const insertSprite = db.prepare("INSERT INTO sprites (id, name, width, height, frames) VALUES (?, ?, ?, ?, ?)");
  const insertFrame = db.prepare("INSERT INTO sprite_frames (sprite_id, frame, png) VALUES (?, ?, ?)");
  for (const s of tables.sprites) {
    insertSprite.run(s.id, s.name, s.width, s.height, s.frames.length);
    s.frames.forEach((png, frame) => insertFrame.run(s.id, frame, png));
  }
  const insertDbTable = db.prepare("INSERT INTO dbtables (id, name, row_count, columns) VALUES (?, ?, ?, ?)");
  for (const t of tables.dbtables) insertDbTable.run(t.id, t.name, t.rowCount, JSON.stringify(t.columns));
  const insertDbRow = db.prepare("INSERT INTO dbrows (id, table_id, name, columns) VALUES (?, ?, ?, ?)");
  for (const r of tables.dbrows) insertDbRow.run(r.id, r.tableId, r.name, JSON.stringify(r.columns));
  const insertGuide = db.prepare("INSERT INTO guides (collection, id, name, grp, data) VALUES (?, ?, ?, ?, ?)");
  for (const g of tables.guides) insertGuide.run(g.collection, g.id, g.name, g.group, JSON.stringify(g.data));
  for (const p of tables.params) insertParam.run(p.id, p.type, p.members ? 1 : 0, JSON.stringify(p.defaultValue));
}

export interface Paging {
  limit: number;
  offset: number;
}

export interface Page<T> {
  rows: T[];
  total: number;
}

function selectPage<T>(
  db: DatabaseSync,
  table: string,
  columns: string,
  conditions: string[],
  args: (string | number)[],
  { limit, offset }: Paging,
  toRow: (row: Record<string, unknown>) => T,
): Page<T> {
  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const total = db.prepare(`SELECT COUNT(*) AS total FROM ${table} ${where}`).get(...args)?.total as number;
  const rows = db.prepare(`SELECT ${columns} FROM ${table} ${where} ORDER BY id LIMIT ? OFFSET ?`).all(...args, limit, offset);
  return { rows: rows.map(toRow), total };
}

export interface EnumSummary {
  id: number;
  keyType: string;
  valueType: string;
  size: number;
  /** The entries' values in key order; only when asked for. */
  values?: Value[];
}

export interface EnumDetail extends Omit<EnumSummary, "values"> {
  defaultValue: Value;
  entries: { key: number; value: Value }[];
}

export function listEnums(db: DatabaseSync, filters: { keyType?: string; valueType?: string; values?: boolean } & Paging): Page<EnumSummary> {
  const conditions: string[] = [];
  const args: string[] = [];
  if (filters.keyType !== undefined) (conditions.push("key_type = ?"), args.push(filters.keyType));
  if (filters.valueType !== undefined) (conditions.push("value_type = ?"), args.push(filters.valueType));
  const columns = `id, key_type, value_type, size${filters.values ? ", entries" : ""}`;
  return selectPage(db, "enums", columns, conditions, args, filters, (row) => ({
    id: row.id as number,
    keyType: row.key_type as string,
    valueType: row.value_type as string,
    size: row.size as number,
    ...(filters.values ? { values: (JSON.parse(row.entries as string) as [number, Value][]).map(([, value]) => value) } : {}),
  }));
}

export function getEnum(db: DatabaseSync, id: number): EnumDetail | undefined {
  const row = db.prepare("SELECT id, key_type, value_type, default_value, size, entries FROM enums WHERE id = ?").get(id);
  if (!row) return undefined;
  const entries = JSON.parse(row.entries as string) as [number, Value][];
  return {
    id: row.id as number,
    keyType: row.key_type as string,
    valueType: row.value_type as string,
    size: row.size as number,
    defaultValue: JSON.parse(row.default_value as string) as Value,
    entries: entries.map(([key, value]) => ({ key, value })),
  };
}

export interface StructSummary {
  id: number;
  paramCount: number;
}

export interface StructDetail {
  id: number;
  params: { id: number; type: string; value: Value }[];
}

/** `param` keeps only the structs that set that param id. */
export function listStructs(db: DatabaseSync, filters: { param?: number } & Paging): Page<StructSummary> {
  const conditions: string[] = [];
  const args: string[] = [];
  if (filters.param !== undefined) {
    // json_each keys are text, so a number would never match.
    conditions.push("EXISTS (SELECT 1 FROM json_each(structs.params) WHERE key = ?)");
    args.push(String(filters.param));
  }
  return selectPage(db, "structs", "id, param_count", conditions, args, filters, (row) => ({
    id: row.id as number,
    paramCount: row.param_count as number,
  }));
}

export function getStruct(db: DatabaseSync, id: number): StructDetail | undefined {
  const row = db.prepare("SELECT id, params FROM structs WHERE id = ?").get(id);
  if (!row) return undefined;
  const typeOf = db.prepare("SELECT type FROM params WHERE id = ?");
  const params = Object.entries(JSON.parse(row.params as string) as Record<string, Value>).map(([paramId, value]) => ({
    id: Number(paramId),
    type: (typeOf.get(Number(paramId))?.type as string | undefined) ?? "unknown",
    value,
  }));
  return { id: row.id as number, params };
}

export interface ParamRecordRow {
  id: number;
  type: string;
  members: boolean;
  defaultValue: Value | null;
}

const toParam = (row: Record<string, unknown>): ParamRecordRow => ({
  id: row.id as number,
  type: row.type as string,
  members: row.members === 1,
  defaultValue: JSON.parse(row.default_value as string) as Value | null,
});

export function listParams(db: DatabaseSync, filters: { type?: string } & Paging): Page<ParamRecordRow> {
  const conditions = filters.type !== undefined ? ["type = ?"] : [];
  const args = filters.type !== undefined ? [filters.type] : [];
  return selectPage(db, "params", "id, type, members, default_value", conditions, args, filters, toParam);
}

export function getParam(db: DatabaseSync, id: number): ParamRecordRow | undefined {
  const row = db.prepare("SELECT id, type, members, default_value FROM params WHERE id = ?").get(id);
  return row ? toParam(row) : undefined;
}

export interface SpriteSummary {
  id: number;
  name: string | null;
  width: number;
  height: number;
  frames: number;
}

const toSprite = (row: Record<string, unknown>): SpriteSummary => ({
  id: row.id as number,
  name: row.name as string | null,
  width: row.width as number,
  height: row.height as number,
  frames: row.frames as number,
});

export function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (character) => `\\${character}`);
}

export function listSprites(db: DatabaseSync, filters: { name?: string; contains?: string } & Paging): Page<SpriteSummary> {
  const conditions: string[] = [];
  const args: string[] = [];
  if (filters.name !== undefined) (conditions.push("name = ? COLLATE NOCASE"), args.push(filters.name));
  if (filters.contains !== undefined) (conditions.push("name LIKE ? ESCAPE '\\'"), args.push(`%${escapeLike(filters.contains)}%`));
  return selectPage(db, "sprites", "id, name, width, height, frames", conditions, args, filters, toSprite);
}

export function getSprite(db: DatabaseSync, id: number): SpriteSummary | undefined {
  const row = db.prepare("SELECT id, name, width, height, frames FROM sprites WHERE id = ?").get(id);
  return row ? toSprite(row) : undefined;
}

export function getSpriteFrame(db: DatabaseSync, id: number, frame: number): Uint8Array<ArrayBuffer> | undefined {
  return db.prepare("SELECT png FROM sprite_frames WHERE sprite_id = ? AND frame = ?").get(id, frame)?.png as Uint8Array<ArrayBuffer> | undefined;
}

export type DbTableSummary = Omit<DbTableRecord, "columns">;

const toDbTableSummary = (row: Record<string, unknown>): DbTableSummary => ({
  id: row.id as number,
  name: row.name as string | null,
  rowCount: row.row_count as number,
});

export function listDbTables(db: DatabaseSync, filters: { name?: string; contains?: string } & Paging): Page<DbTableSummary> {
  const conditions: string[] = [];
  const args: string[] = [];
  if (filters.name !== undefined) (conditions.push("name = ? COLLATE NOCASE"), args.push(filters.name));
  if (filters.contains !== undefined) (conditions.push("name LIKE ? ESCAPE '\\'"), args.push(`%${escapeLike(filters.contains)}%`));
  return selectPage(db, "dbtables", "id, name, row_count", conditions, args, filters, toDbTableSummary);
}

export function getDbTable(db: DatabaseSync, id: number): DbTableRecord | undefined {
  const row = db.prepare("SELECT id, name, row_count, columns FROM dbtables WHERE id = ?").get(id);
  return row ? { ...toDbTableSummary(row), columns: JSON.parse(row.columns as string) as DbColumn[] } : undefined;
}

const toDbRow = (row: Record<string, unknown>): DbRowRecord => ({
  id: row.id as number,
  tableId: row.table_id as number,
  name: row.name as string | null,
  columns: JSON.parse(row.columns as string) as DbColumn[],
});

export function listDbRows(db: DatabaseSync, filters: { table?: number; name?: string; contains?: string } & Paging): Page<DbRowRecord> {
  const conditions: string[] = [];
  const args: (string | number)[] = [];
  if (filters.table !== undefined) (conditions.push("table_id = ?"), args.push(filters.table));
  if (filters.name !== undefined) (conditions.push("name = ? COLLATE NOCASE"), args.push(filters.name));
  if (filters.contains !== undefined) (conditions.push("name LIKE ? ESCAPE '\\'"), args.push(`%${escapeLike(filters.contains)}%`));
  return selectPage(db, "dbrows", "id, table_id, name, columns", conditions, args, filters, toDbRow);
}

export function getDbRow(db: DatabaseSync, id: number): DbRowRecord | undefined {
  const row = db.prepare("SELECT id, table_id, name, columns FROM dbrows WHERE id = ?").get(id);
  return row ? toDbRow(row) : undefined;
}

/** The big arrays are left out of lists. */
const DETAIL_ONLY = ["unlocks", "assignments"];

export function listGuides(db: DatabaseSync, collection: GuideCollection, filters: { name?: string; contains?: string; group?: string } & Paging): Page<object> {
  const conditions = ["collection = ?"];
  const args: string[] = [collection];
  if (filters.name !== undefined) (conditions.push("name = ? COLLATE NOCASE"), args.push(filters.name));
  if (filters.contains !== undefined) (conditions.push("name LIKE ? ESCAPE '\\'"), args.push(`%${escapeLike(filters.contains)}%`));
  if (filters.group !== undefined) (conditions.push("grp = ?"), args.push(filters.group));
  return selectPage(db, "guides", "data", conditions, args, filters, (row) =>
    Object.fromEntries(Object.entries(JSON.parse(row.data as string) as object).filter(([key]) => !DETAIL_ONLY.includes(key))),
  );
}

export function getGuide(db: DatabaseSync, collection: GuideCollection, id: number): object | undefined {
  const row = db.prepare("SELECT data FROM guides WHERE collection = ? AND id = ?").get(collection, id);
  return row ? (JSON.parse(row.data as string) as object) : undefined;
}

const toRegion = (row: Record<string, unknown>) => {
  const id = row.id as number;
  return { id, ...regionPosition(id), locationCount: row.location_count as number };
};

export function listMapRegions(db: DatabaseSync, { limit, offset }: { limit: number; offset: number }) {
  const total = db.prepare("SELECT COUNT(*) AS total FROM map_regions").get()?.total as number;
  const rows = db.prepare("SELECT id, location_count FROM map_regions ORDER BY id LIMIT ? OFFSET ?").all(limit, offset);
  return { rows: rows.map(toRegion), total };
}

export function getMapRegion(db: DatabaseSync, id: number) {
  const row = db.prepare("SELECT id, location_count FROM map_regions WHERE id = ?").get(id);
  return row ? toRegion(row) : undefined;
}

export function getMapFile(db: DatabaseSync, id: number, file: "terrain" | "locations"): Uint8Array | undefined {
  return db.prepare(`SELECT ${file} AS data FROM map_regions WHERE id = ?`).get(id)?.data as Uint8Array | undefined;
}

/** One page of an object's packed placements, cut out in SQL so that common objects are not loaded whole. */
export function getObjectPlacements(db: DatabaseSync, objectId: number, { limit, offset }: { limit: number; offset: number }) {
  const row = db
    .prepare("SELECT length(data) AS size, substr(data, ?, ?) AS page FROM object_locations WHERE object_id = ?")
    .get(offset * PLACEMENT_BYTES + 1, limit * PLACEMENT_BYTES, objectId);
  return {
    total: row ? (row.size as number) / PLACEMENT_BYTES : 0,
    data: (row?.page as Uint8Array | undefined) ?? new Uint8Array(),
  };
}
