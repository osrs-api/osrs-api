import { loadCache, DBRow, DBTable, GameVal, NPC, ScriptVarType } from "@abextm/cache2/node";
const cache = await loadCache("data/cache/cache");
const rNames = await GameVal.all(cache, 9);
const rows = await DBRow.all(cache);
const rowsOf = (t) => rows.filter((r) => r.table === t);
const fmt = (v) => typeof v === "bigint" ? v.toString() : v;
function dump(table, n) {
  const rs = rowsOf(table);
  console.log(`\n== table ${table}: ${rs.length} rows`);
  for (const r of rs.slice(0, n)) {
    const cols = r.values.map((c, i) => c && c.length ? `c${i}=${c.map(fmt).join("|")}` : null).filter(Boolean);
    console.log(`row ${r.id} (${rNames.get(r.id)?.name}):`, cols.join("  ").slice(0, 700));
  }
}
dump(113, 4);  // slayer_task
dump(114, 2);  // slayer_master_task
dump(0, 2);    // quest
const npcs = await NPC.all(cache);
const p50 = new Map(); for (const n of npcs) { const v = n.params.get(50); if (v !== undefined) p50.set(v, (p50.get(v) || []).concat(n.name)); }
console.log("\nNPC param50 -> names:", [...p50].slice(0, 6).map(([k, v]) => `${k}: ${[...new Set(v)].slice(0, 3).join("/")}`).join(" ; "));
const taskRowIds = new Set(rowsOf(113).map((r) => r.id));
let inRows = 0; for (const k of p50.keys()) if (taskRowIds.has(k)) inRows++;
console.log("param50 distinct", p50.size, "equal to slayer_task row ids:", inRows);
