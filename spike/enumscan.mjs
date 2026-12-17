import { loadCache, Enum, NPC } from "@abextm/cache2/node";
const cache = await loadCache("data/cache/cache");
const enums = await Enum.all(cache);
const hits = [];
for (const e of enums) for (const [k, v] of e.map) if (typeof v === "string" && /^(undead|demon|dragon|fiery|vampyre|kalphite|xerician|golem|shade|penance)s?$/i.test(v)) hits.push([e.id, k, v, e.keyTypeChar, e.map.size]);
console.log("enum string hits:", hits.slice(0, 15));
// Where are enums with many entries whose keys are category ids of known undead (274/257)?
const withCat = enums.filter((e) => e.map.has(274) || e.map.has(347));
console.log("enums having key 274 or 347:", withCat.map((e) => `${e.id}(${e.map.size},${e.keyTypeChar}->${e.valueTypeChar}) 274=${e.map.get(274)} 347=${e.map.get(347)}`).slice(0, 8));
// NPC.category is in which range
const npcs = await NPC.all(cache);
const cats = new Map(); for (const n of npcs) if (n.category > 0) cats.set(n.category, (cats.get(n.category) || 0) + 1);
console.log("distinct npc categories:", cats.size, "NPCs with category>0:", [...cats.values()].reduce((a, b) => a + b, 0));
