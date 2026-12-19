import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { decodeCache } from "./decode.js";
import { writeDatabase } from "./db.js";

const [cacheDir, databasePath, cacheId, build] = process.argv.slice(2);
if (!cacheDir || !databasePath) {
  console.error("Usage: load <cacheDir> <databasePath> [openRs2CacheId [gameBuild]]");
  process.exit(2);
}

const { entities, relations, tables } = await decodeCache(cacheDir);
mkdirSync(dirname(databasePath), { recursive: true });
writeDatabase(databasePath, entities, relations, {
  ...(cacheId ? { cacheId } : {}),
  ...(build ? { build } : {}),
  loadedAt: new Date().toISOString(),
}, tables);

const counts = new Map<string, number>();
for (const { type, kind } of entities) counts.set(`${type}/${kind}`, (counts.get(`${type}/${kind}`) ?? 0) + 1);
console.log(`Wrote ${databasePath}: ${entities.length} entities, ${relations.length} relations, ${tables.enums.length} enums, ${tables.structs.length} structs, ${tables.params.length} params, ${tables.dbtables.length} dbtables, ${tables.dbrows.length} dbrows, ${tables.mapRegions.length} map regions`);
for (const [key, count] of [...counts].sort()) console.log(`  ${key.padEnd(22)} ${count}`);
