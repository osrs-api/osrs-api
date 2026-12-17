import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDatabase, openReadOnly, populate, readRevision, writeDatabase } from "./db.js";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "osrs-api-db-"));
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe("readRevision", () => {
  it("reads the id and build the database was made from", () => {
    const db = createDatabase(":memory:");
    populate(db, [], [], { cacheId: "2807", build: "243" });
    expect(readRevision(db)).toEqual({ id: 2807, build: 243 });
  });

  it("returns undefined for a database made before builds were recorded", () => {
    const db = createDatabase(":memory:");
    populate(db, [], [], { cacheId: "2807" });
    expect(readRevision(db)).toBeUndefined();
  });

  it("returns undefined for a database made by a different schema version", () => {
    const db = createDatabase(":memory:");
    populate(db, [], [], { cacheId: "2807", build: "243" });
    db.exec("UPDATE meta SET value = '0' WHERE key = 'schema'");
    expect(readRevision(db)).toBeUndefined();
    db.exec("DELETE FROM meta WHERE key = 'schema'");
    expect(readRevision(db)).toBeUndefined();
  });

  it("returns undefined for an empty or damaged file instead of throwing", async () => {
    await writeFile(join(dir, "empty.db"), "");
    expect(readRevision(openReadOnly(join(dir, "empty.db")))).toBeUndefined();
    await writeFile(join(dir, "junk.db"), "this is not a database, just text padding ".repeat(50));
    expect(readRevision(openReadOnly(join(dir, "junk.db")))).toBeUndefined();
  });
});

describe("writeDatabase", () => {
  it("leaves only the finished file, readable with its metadata", async () => {
    const path = join(dir, "osrs.db");
    writeDatabase(path, [], [], { cacheId: "9", build: "1" });
    expect(readRevision(new DatabaseSync(path, { readOnly: true }))).toEqual({ id: 9, build: 1 });
    expect((await import("node:fs")).readdirSync(dir)).toEqual(["osrs.db"]);
  });
});
