import { readFileSync } from "node:fs";
import { loadCache, NPC } from "@abextm/cache2/node";
const W = "/tmp/claude-1000/s/541203518590/scratchpad/wiki";
const mons = JSON.parse(readFileSync(`${W}/monsters.json`));
const cache = await loadCache("data/cache/cache");
const npcs = new Map((await NPC.all(cache)).map((n) => [n.id, n]));
console.log("wiki monster rows", mons.length, "cache npcs", npcs.size);

// join: wiki row -> cache npc by id
const joined = [];
for (const m of mons) for (const id of m.id ?? []) { const n = npcs.get(Number(id)); if (n) joined.push([m, n]); }
console.log("joined pairs", joined.length, "distinct npc ids", new Set(joined.map(([, n]) => n.id)).size);

const numFields = Object.keys(mons[0]).filter((k) => !["page_name","page_name_sub","id","max_hit","attribute","attack_style","slayer_category","venom_resistance","elemental_weakness","thrall_immune","cannon_immune","burn_immune","poisonous","is_aggressive"].includes(k));
const direct = { hitpoints: "hitpoints", combat_level: "combatLevel", attack_level: "attack", strength_level: "strength", defence_level: "defence", ranged_level: "ranged", magic_level: "magic", size: "size" };

const paramIds = new Set(); for (const [, n] of joined) for (const k of n.params.keys()) paramIds.add(k);
function score(f, get) {
  let n = 0, hit = 0;
  for (const [m, npc] of joined) { const w = m[f]; if (typeof w !== "number" || w === 0) continue; n++; if (get(npc) === w) hit++; }
  return [hit, n];
}
console.log("\n== numeric wiki field -> best cache source (agreement on rows where wiki value != 0)");
for (const f of numFields) {
  const cands = [];
  if (direct[f]) { const [h, n] = score(f, (x) => x[direct[f]]); if (n) cands.push([`field:${direct[f]}`, h, n]); }
  for (const p of paramIds) { const [h, n] = score(f, (x) => x.params.get(p) ?? 0); if (n >= 10 && h > 0) cands.push([`param:${p}`, h, n]); }
  cands.sort((a, b) => b[1] / b[2] - a[1] / a[2] || b[1] - a[1]);
  console.log(f.padEnd(30), cands.slice(0, 3).map(([s, h, n]) => `${s} ${h}/${n} (${(100 * h / n).toFixed(0)}%)`).join("  |  ") || "no match");
}
