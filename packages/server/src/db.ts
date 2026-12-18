import { closeSync, fsyncSync, openSync, renameSync, rmSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { Revision } from "./openrs2.js";
import type { Condition, Entity, EntityKind, EntityType, Relation, RelationType } from "./model.js";
import { EMPTY_TABLES, type GameTables } from "./tables.js";
import { insertTables, TABLES_SCHEMA } from "./tables-db.js";

/** Bump when the tables or the decoded fields change, so existing databases are rebuilt on the next start. */
export const SCHEMA_VERSION = 2;

const SCHEMA = `
  CREATE TABLE entities (
    type TEXT NOT NULL,
    id INTEGER NOT NULL,
    name TEXT,
    kind TEXT NOT NULL,
    data TEXT NOT NULL,
    PRIMARY KEY (type, id)
  ) WITHOUT ROWID;
  CREATE INDEX entities_name ON entities (type, name COLLATE NOCASE);
  CREATE INDEX entities_kind ON entities (type, kind);
  CREATE TABLE relations (
    type TEXT NOT NULL,
    from_id INTEGER NOT NULL,
    relation TEXT NOT NULL,
    to_id INTEGER NOT NULL,
    condition TEXT
  );
  CREATE INDEX relations_from ON relations (type, from_id);
  CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;
  ${TABLES_SCHEMA}
`;

export interface EntityRecord {
  id: number;
  name: string | null;
  kind: EntityKind;
  [field: string]: unknown;
}

export interface RelationRecord {
  relation: RelationType;
  id: number;
  name: string | null;
  kind: EntityKind;
  condition?: Condition;
}

export interface ListOptions {
  name?: string;
  contains?: string;
  kinds: readonly EntityKind[];
  limit: number;
  offset: number;
}

export function createDatabase(path: string): DatabaseSync {
  const db = new DatabaseSync(path);
  db.exec(SCHEMA);
  return db;
}

export function openReadOnly(path: string): DatabaseSync {
  return new DatabaseSync(path, { readOnly: true });
}

export function populate(db: DatabaseSync, entities: Entity[], relations: Relation[], meta: Record<string, string>, tables: GameTables = EMPTY_TABLES): void {
  const insertEntity = db.prepare("INSERT INTO entities (type, id, name, kind, data) VALUES (?, ?, ?, ?, ?)");
  const insertRelation = db.prepare(
    "INSERT INTO relations (type, from_id, relation, to_id, condition) VALUES (?, ?, ?, ?, ?)",
  );
  const insertMeta = db.prepare("INSERT INTO meta (key, value) VALUES (?, ?)");
  db.exec("BEGIN");
  try {
    for (const e of entities) insertEntity.run(e.type, e.id, e.name, e.kind, JSON.stringify(e.data));
    for (const r of relations) {
      insertRelation.run(r.type, r.from, r.relation, r.to, r.condition ? JSON.stringify(r.condition) : null);
    }
    insertTables(db, tables);
    for (const [key, value] of Object.entries({ ...meta, schema: String(SCHEMA_VERSION) })) insertMeta.run(key, value);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

/** Builds the file beside its destination, flushes it, and renames it into place, so a crash leaves the old file or the whole new one. */
export function writeDatabase(path: string, entities: Entity[], relations: Relation[], meta: Record<string, string>, tables: GameTables = EMPTY_TABLES): void {
  const temporary = `${path}.tmp`;
  rmSync(temporary, { force: true });
  const db = createDatabase(temporary);
  try {
    db.exec("PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF");
    populate(db, entities, relations, meta, tables);
  } finally {
    db.close();
  }
  const fd = openSync(temporary, "r+");
  try {
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  renameSync(temporary, path);
}

function toRecord(row: Record<string, unknown>): EntityRecord {
  return {
    id: row.id as number,
    name: row.name as string | null,
    kind: row.kind as EntityKind,
    ...(JSON.parse(row.data as string) as Record<string, unknown>),
  };
}

export function getEntity(db: DatabaseSync, type: EntityType, id: number): EntityRecord | undefined {
  const row = db.prepare("SELECT id, name, kind, data FROM entities WHERE type = ? AND id = ?").get(type, id);
  return row ? toRecord(row) : undefined;
}

function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (character) => `\\${character}`);
}

export function listEntities(
  db: DatabaseSync,
  type: EntityType,
  options: ListOptions,
): { rows: EntityRecord[]; total: number } {
  const conditions = ["type = ?", `kind IN (${options.kinds.map(() => "?").join(", ")})`];
  const params: (string | number)[] = [type, ...options.kinds];
  if (options.name !== undefined) {
    conditions.push("name = ? COLLATE NOCASE");
    params.push(options.name);
  }
  if (options.contains !== undefined) {
    conditions.push("name LIKE ? ESCAPE '\\'");
    params.push(`%${escapeLike(options.contains)}%`);
  }
  const where = conditions.join(" AND ");
  const total = db.prepare(`SELECT COUNT(*) AS total FROM entities WHERE ${where}`).get(...params)?.total as number;
  const rows = db
    .prepare(`SELECT id, name, kind, data FROM entities WHERE ${where} ORDER BY id LIMIT ? OFFSET ?`)
    .all(...params, options.limit, options.offset);
  return { rows: rows.map(toRecord), total };
}

export function getRelations(db: DatabaseSync, type: EntityType, id: number): RelationRecord[] {
  const rows = db
    .prepare(
      `SELECT r.relation, r.to_id AS id, e.name, e.kind, r.condition
       FROM relations r JOIN entities e ON e.type = r.type AND e.id = r.to_id
       WHERE r.type = ? AND r.from_id = ?
       ORDER BY r.relation, r.to_id, r.rowid`,
    )
    .all(type, id);
  return rows.map((row) => ({
    relation: row.relation as RelationType,
    id: row.id as number,
    name: row.name as string | null,
    kind: row.kind as EntityKind,
    ...(row.condition ? { condition: JSON.parse(row.condition as string) as Condition } : {}),
  }));
}

/** Undefined for a file that is empty, damaged, or made by an older schema, so the caller rebuilds it. */
export function readRevision(db: DatabaseSync): Revision | undefined {
  try {
    const { cacheId, build, schema } = getMeta(db);
    if (schema !== String(SCHEMA_VERSION)) return undefined;
    const revision = { id: Number(cacheId), build: Number(build) };
    return cacheId && build && Number.isFinite(revision.id) && Number.isFinite(revision.build) ? revision : undefined;
  } catch {
    return undefined;
  }
}

export function getMeta(db: DatabaseSync): Record<string, string> {
  const rows = db.prepare("SELECT key, value FROM meta").all();
  return Object.fromEntries(rows.map((row) => [row.key as string, row.value as string]));
}
