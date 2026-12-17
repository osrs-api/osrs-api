import { loadCache, Item, NPC, Obj, Enum, Struct, Param, Sprites } from "@abextm/cache2/node";

const cachePath = process.argv[2];
const cache = await loadCache(cachePath);

async function timed(label, fn) {
  const t = Date.now();
  const out = await fn();
  console.log(`${label}: ${Array.isArray(out) ? out.length : "?"} in ${Date.now() - t}ms`);
  return out;
}

const items = await timed("items", () => Item.all(cache));
const npcs = await timed("npcs", () => NPC.all(cache));
const objs = await timed("objects", () => Obj.all(cache));
await timed("enums", () => Enum.all(cache));
await timed("structs", () => Struct.all(cache));
await timed("params", () => Param.all(cache));
await timed("sprites", () => Sprites.all(cache));
console.log("heap MB", Math.round(process.memoryUsage().heapUsed / 1e6), "rss MB", Math.round(process.memoryUsage().rss / 1e6));

const named = (a) => a.filter((x) => x.name && x.name !== "null").length;
console.log("named items", named(items), "named npcs", named(npcs), "named objs", named(objs));

const find = (a, name) => a.filter((x) => x.name === name);
const show = (label, x) => console.log(label, JSON.stringify(x, (k, v) => (typeof v === "bigint" ? v.toString() : v instanceof Map ? Object.fromEntries(v) : ArrayBuffer.isView(v) ? Array.from(v) : v)).slice(0, 1500));

const whip = find(items, "Abyssal whip")[0];
show("WHIP", whip);

console.log("--- NPC stats check");
for (const n of ["Zulrah", "Vorkath", "Goblin", "General Graardor", "Man"]) {
  const hit = find(npcs, n)[0];
  if (hit) console.log(n, { id: hit.id, combatLevel: hit.combatLevel, hp: hit.hitpoints, atk: hit.attack, str: hit.strength, def: hit.defence, rng: hit.ranged, mag: hit.magic, size: hit.size });
}
const withHp = npcs.filter((n) => n.hitpoints > 0).length;
const withCombat = npcs.filter((n) => n.combatLevel > 0).length;
console.log("npcs with hitpoints>0:", withHp, "with combatLevel>0:", withCombat);

console.log("--- item stat params check (abyssal whip params)");
console.log(Object.fromEntries(whip.params));
const equipParamCount = items.filter((i) => i.params && i.params.size > 0).length;
console.log("items with any params:", equipParamCount);
