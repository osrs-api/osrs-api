import { readFileSync } from "node:fs";
import { loadCache, Item } from "@abextm/cache2/node";
const W = "/tmp/claude-1000/s/541203518590/scratchpad/wiki";
const bon = JSON.parse(readFileSync(`${W}/bonuses.json`));
const inf = JSON.parse(readFileSync(`${W}/items.json`));
const cache = await loadCache("data/cache/cache");
const items = new Map((await Item.all(cache)).map((i) => [i.id, i]));
// wiki: page_name_sub -> bonuses row ; infobox_item gives ids per page_name_sub
const bonBySub = new Map(bon.map((b) => [b.page_name_sub ?? b.page_name, b]));
const joined = [];
for (const r of inf) { const sub = r.page_name_sub ?? r.page_name; for (const id of r.item_id ?? []) { const it = items.get(Number(id)); const b = bonBySub.get(sub); if (it && b) joined.push([b, it, r]); } }
console.log("wiki bonus rows", bon.length, "item rows", inf.length, "joined (bonus-bearing)", joined.length);
const fields = ["stab_attack_bonus","slash_attack_bonus","crush_attack_bonus","magic_attack_bonus","range_attack_bonus","stab_defence_bonus","slash_defence_bonus","crush_defence_bonus","magic_defence_bonus","range_defence_bonus","strength_bonus","ranged_strength_bonus","prayer_bonus","magic_damage_bonus","weapon_attack_speed"];
const pids = new Set(); for (const [, it] of joined) for (const k of it.params.keys()) pids.add(k);
for (const f of fields) {
  const c = [];
  for (const p of pids) { let h = 0, n = 0; for (const [b, it] of joined) { const w = b[f]; if (typeof w !== "number" || w === 0) continue; n++; if ((it.params.get(p) ?? 0) === w) h++; } if (n >= 15 && h) c.push([p, h, n]); }
  c.sort((a, b) => b[1] / b[2] - a[1] / a[2]);
  console.log(f.padEnd(26), c.slice(0, 2).map(([p, h, n]) => `param:${p} ${h}/${n} (${(100 * h / n).toFixed(0)}%)`).join("  ") || "no match");
}
// slot / non-bonus item fields vs cache fields
const chk = (label, pred) => { let h = 0, n = 0; for (const [, it, r] of joined) { const res = pred(it, r); if (res === null) continue; n++; if (res) h++; } console.log(label.padEnd(34), `${h}/${n} (${(100 * h / n).toFixed(0)}%)`); };
chk("weight(kg*1000) vs cache.weight", (it, r) => (typeof r.weight === "number" ? Math.round(r.weight * 1000) === it.weight : null));
chk("value vs cache.price", (it, r) => (typeof r.value === "number" ? r.value === it.price : null));
chk("high_alch vs floor(price*0.6)", (it, r) => (typeof r.high_alchemy_value === "number" && r.high_alchemy_value > 0 ? r.high_alchemy_value === Math.floor(it.price * 0.6) : null));
chk("tradeable vs isTradeable", (it, r) => (typeof r.tradeable === "boolean" ? r.tradeable === it.isTradeable : null));
chk("members vs isMembers", (it, r) => (typeof r.is_members_only === "boolean" ? r.is_members_only === it.isMembers : null));
// buy limit anywhere?
const all = [...items.values()];
const wj = inf.flatMap((r) => (r.item_id ?? []).map((id) => [r, items.get(Number(id))])).filter(([r, it]) => it && typeof r.buy_limit === "number");
const cnt = new Map(); for (const [r, it] of wj) for (const [k, v] of it.params) if (v === r.buy_limit) cnt.set(k, (cnt.get(k) || 0) + 1);
console.log("buy_limit rows", wj.length, "params equal to buy_limit:", [...cnt].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `p${k}:${v}`).join(" "));
