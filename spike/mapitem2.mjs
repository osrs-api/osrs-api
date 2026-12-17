import { readFileSync } from "node:fs";
import { loadCache, Item } from "@abextm/cache2/node";
const W = "/tmp/claude-1000/s/541203518590/scratchpad/wiki";
const bon = JSON.parse(readFileSync(`${W}/bonuses.json`));
const inf = JSON.parse(readFileSync(`${W}/items.json`));
const cache = await loadCache("data/cache/cache");
const items = new Map((await Item.all(cache)).map((i) => [i.id, i]));
const bonBySub = new Map(bon.map((b) => [b.page_name_sub ?? b.page_name, b]));
const joined = [];
for (const r of inf) { const sub = r.page_name_sub ?? r.page_name; for (const id of r.item_id ?? []) { const it = items.get(Number(id)); const b = bonBySub.get(sub); if (it && b) joined.push([b, it, sub, id]); } }
// magic damage: try scale factors and also relation to any param
for (const scale of [1, 10, 100, 0.1]) {
  const c = new Map(); let n = 0;
  for (const [b, it] of joined) { const w = b.magic_damage_bonus; if (typeof w !== "number" || w === 0) continue; n++; for (const [k, v] of it.params) if (typeof v === "number" && Math.abs(v - w * scale) < 1e-9) c.set(k, (c.get(k) || 0) + 1); }
  console.log(`magic_damage x${scale}: rows ${n}`, [...c].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `p${k}:${v}`).join(" "));
}
for (const nm of ["Occult necklace", "Kodai wand", "Tormented bracelet", "Imbued saradomin cape", "Eye of ayak", "Twisted bow", "Blowpipe", "Rune arrow", "Dragon arrow"]) {
  const hit = joined.find(([, , sub]) => sub === nm || sub.startsWith(nm + "#")) ;
  if (hit) { const [b, it] = hit; console.log(nm.padEnd(24), "id", it.id, "wiki(mdmg,rstr)=", b.magic_damage_bonus, b.ranged_strength_bonus, "params", JSON.stringify(Object.fromEntries(it.params))); }
  else console.log(nm, "not joined");
}
// ranged strength: where p12 != wiki, is p189 == wiki?
let both = 0, p12 = 0, p189 = 0, neither = 0, n = 0;
for (const [b, it] of joined) { const w = b.ranged_strength_bonus; if (typeof w !== "number" || w === 0) continue; n++; const a = it.params.get(12) === w, c = it.params.get(189) === w; if (a && c) both++; else if (a) p12++; else if (c) p189++; else neither++; }
console.log("ranged strength rows", n, "p12 only", p12, "p189 only", p189, "both", both, "neither", neither);
