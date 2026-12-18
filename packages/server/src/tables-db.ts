import type { DatabaseSync } from "node:sqlite";
import type { GameTables, Value } from "./tables.js";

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
`;

export function insertTables(db: DatabaseSync, tables: GameTables): void {
  const insertEnum = db.prepare("INSERT INTO enums (id, key_type, value_type, default_value, size, entries) VALUES (?, ?, ?, ?, ?, ?)");
  const insertStruct = db.prepare("INSERT INTO structs (id, param_count, params) VALUES (?, ?, ?)");
  const insertParam = db.prepare("INSERT INTO params (id, type, members, default_value) VALUES (?, ?, ?, ?)");
  for (const e of tables.enums) {
    insertEnum.run(e.id, e.keyType, e.valueType, JSON.stringify(e.defaultValue), e.entries.length, JSON.stringify(e.entries));
  }
  for (const s of tables.structs) insertStruct.run(s.id, Object.keys(s.params).length, JSON.stringify(s.params));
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
}

export interface EnumDetail extends EnumSummary {
  defaultValue: Value;
  entries: { key: number; value: Value }[];
}

export function listEnums(db: DatabaseSync, filters: { keyType?: string; valueType?: string } & Paging): Page<EnumSummary> {
  const conditions: string[] = [];
  const args: string[] = [];
  if (filters.keyType !== undefined) (conditions.push("key_type = ?"), args.push(filters.keyType));
  if (filters.valueType !== undefined) (conditions.push("value_type = ?"), args.push(filters.valueType));
  return selectPage(db, "enums", "id, key_type, value_type, size", conditions, args, filters, (row) => ({
    id: row.id as number,
    keyType: row.key_type as string,
    valueType: row.value_type as string,
    size: row.size as number,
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
