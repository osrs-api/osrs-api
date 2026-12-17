import { loadCache, NPC, Item, Param, Enum, Struct } from "@abextm/cache2/node";
const cache = await loadCache("data/cache/cache");
const params = new Map((await Param.all(cache)).map((p) => [p.id, p]));
const tchar = (p) => (p ? String.fromCharCode(p.typeChar) : "?");
function catalog(label, list) {
  const m = new Map();
  for (const e of list) for (const [k, v] of e.params) { const r = m.get(k) ?? { n: 0, vals: new Set() }; r.n++; if (r.vals.size < 400) r.vals.add(v); m.set(k, r); }
  console.log(`\n== ${label} params in use: ${m.size}`);
  for (const [k, r] of [...m].sort((a, b) => b[1].n - a[1].n).slice(0, 45)) { const p = params.get(k); console.log(`${String(k).padStart(5)} type=${tchar(p)} def=${p?.defaultString ?? p?.defaultInt} used=${String(r.n).padStart(5)} distinct=${String(r.vals.size).padStart(3)} sample=${[...r.vals].slice(0, 5).map((v) => (typeof v === "string" ? JSON.stringify(v.slice(0, 22)) : v)).join(",")}`); }
}
catalog("NPC", await NPC.all(cache));
const items = await Item.all(cache);
catalog("ITEM", items);
const find = ["Wind Strike", "Thick Skin", "Protect from Magic", "Fire Surge", "Superheat Item", "Piety"];
const enums = await Enum.all(cache), structs = await Struct.all(cache);
for (const q of find) {
  const e = enums.filter((x) => [...x.map.values()].includes(q)).map((x) => `enum ${x.id}`);
  const s = structs.filter((x) => [...x.params.values()].includes(q)).map((x) => `struct ${x.id}{${[...x.params].slice(0, 6).map(([k, v]) => `${k}:${typeof v === "string" ? v.slice(0, 14) : v}`).join(",")}}`);
  console.log(`"${q}" ->`, [...e.slice(0, 3), ...s.slice(0, 2)].join(" | ") || "not found");
}
