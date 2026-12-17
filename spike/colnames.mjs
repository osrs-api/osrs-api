import { loadCache, GameVal, DBRow } from "@abextm/cache2/node";
const cache = await loadCache("data/cache/cache");
const t = await GameVal.all(cache, 10);
for (const id of [0, 113, 114, 115, 116, 117, 118, 213, 78]) { const g = t.get(id); console.log(id, g?.name, g?.files ? JSON.stringify([...g.files]) : "(no files)"); }
// other gameval groups with files?
const all = await GameVal.all(cache);
for (const [gid, m] of all) { let withFiles = 0; for (const g of m.values()) if (g.files && g.files.size) withFiles++; if (withFiles) console.log("group", gid, "entries with files:", withFiles); }
