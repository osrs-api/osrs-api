import { readFileSync } from "node:fs";
import { loadCache, NPC } from "@abextm/cache2/node";
const W = "/tmp/claude-1000/s/541203518590/scratchpad/wiki";
const mons = JSON.parse(readFileSync(`${W}/monsters.json`));
const cache = await loadCache("data/cache/cache");
const npcs = new Map((await NPC.all(cache)).map((n) => [n.id, n]));
const joined = [];
for (const m of mons) for (const id of m.id ?? []) { const n = npcs.get(Number(id)); if (n) joined.push([m, n]); }

// 1. attack speed: default when param absent?
for (const dflt of [4, 0]) { let h = 0, n = 0; for (const [m, x] of joined) { if (typeof m.attack_speed !== "number" || m.attack_speed === 0) continue; n++; if ((x.params.get(14) ?? dflt) === m.attack_speed) h++; } console.log(`attack_speed vs param14 default=${dflt}: ${h}/${n} ${(100*h/n).toFixed(0)}%`); }

// 2. ranged defence: any param (incl combos) equal to wiki light/standard/heavy for rows where it differs from stab def
for (const f of ["light_range_defence_bonus", "standard_range_defence_bonus", "heavy_range_defence_bonus", "range_defence_bonus"]) {
  const rows = joined.filter(([m]) => typeof m[f] === "number" && m[f] !== 0 && m[f] !== m.stab_defence_bonus);
  const cnt = new Map();
  for (const [m, x] of rows) for (const [k, v] of x.params) if (v === m[f]) cnt.set(k, (cnt.get(k) || 0) + 1);
  console.log(f, "rows distinct-from-stab:", rows.length, "top params:", [...cnt].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k}:${v}`).join(" "));
}
// 3. max hit
const parse = (s) => (String(s).match(/\d+/g) ?? []).map(Number);
const mh = joined.filter(([m]) => (m.max_hit ?? []).length);
console.log("rows with wiki max_hit:", mh.length);
const cnt = new Map();
for (const [m, x] of mh) { const vals = new Set((m.max_hit).flatMap(parse)); for (const [k, v] of x.params) if (typeof v === "number" && vals.has(v) && v > 0) cnt.set(k, (cnt.get(k) || 0) + 1); }
console.log("params whose value appears in wiki max_hit:", [...cnt].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k}:${v}`).join(" "));
// 4. categorical: purity of wiki field given param value
const cats = ["attribute", "attack_style", "slayer_category", "elemental_weakness", "venom_resistance", "thrall_immune", "cannon_immune", "burn_immune", "poisonous", "is_aggressive"];
const nums = ["slayer_level", "slayer_experience", "respawn_time", "poison_resistance", "magic_resistance", "flat_armour", "freeze_resistance", "elemental_weakness_percent", "experience_bonus"];
const pids = new Set(); for (const [, x] of joined) for (const k of x.params.keys()) pids.add(k);
function purity(f) {
  const res = [];
  const key = (m) => JSON.stringify(Array.isArray(m[f]) ? [...m[f]].sort() : m[f] ?? null);
  const base = new Map(); for (const [m] of joined) base.set(key(m), (base.get(key(m)) || 0) + 1);
  const baseline = Math.max(...base.values()) / joined.length;
  for (const p of pids) {
    const groups = new Map();
    for (const [m, x] of joined) { const pv = x.params.get(p) ?? "∅"; const g = groups.get(pv) ?? new Map(); g.set(key(m), (g.get(key(m)) || 0) + 1); groups.set(pv, g); }
    let right = 0, nonNull = 0; for (const g of groups.values()) right += Math.max(...g.values());
    const present = joined.filter(([, x]) => x.params.has(p)).length; if (present < 20) continue;
    res.push([p, right / joined.length, present, groups.size]);
  }
  res.sort((a, b) => b[1] - a[1]);
  return [baseline, res.slice(0, 3)];
}
for (const f of [...cats, ...nums]) { const [b, top] = purity(f); console.log(f.padEnd(28), "baseline", b.toFixed(2), "| best params:", top.map(([p, s, pres, ng]) => `p${p} purity ${s.toFixed(2)} (present ${pres}, ${ng} values)`).join("  ")); }
