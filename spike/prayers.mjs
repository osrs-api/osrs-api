import { loadCache, Item, DBRow, GameVal, Param } from "@abextm/cache2/node";
const cache = await loadCache("data/cache/cache");
const items = await Item.all(cache), rows = await DBRow.all(cache);
const rn = await GameVal.all(cache, 9);
for (const q of ["Thick Skin", "Piety", "Protect from Magic", "Rapid Heal"]) {
  const it = items.filter((i) => [...i.params.values()].includes(q) || i.name === q).map((i) => `item ${i.id} "${i.name}" params ${[...i.params].slice(0, 8).map(([k, v]) => `${k}:${typeof v === "string" ? v.slice(0, 18) : v}`).join(",")}`);
  const rw = rows.filter((r) => r.values.some((c) => c?.includes(q))).map((r) => `dbrow ${r.id}(${rn.get(r.id)?.name}) table ${r.table}`);
  console.log(`"${q}" ->`, [...it.slice(0, 2), ...rw.slice(0, 2)].join(" | ") || "not found");
}
const spells = items.filter((i) => i.params.has(601));
console.log("spell-items:", spells.length, "sample", spells.slice(0, 3).map((s) => `${s.id}:${s.params.get(601)}`).join(", "));
const ws = spells.find((s) => s.params.get(601) === "Wind Strike");
console.log("Wind Strike item", ws?.id, JSON.stringify(Object.fromEntries(ws?.params ?? [])));
