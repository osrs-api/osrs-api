import { loadCache, NPC, Param, Struct, Enum, Item, ScriptVarType } from "@abextm/cache2/node";
const cache = await loadCache("data/cache/cache");
const params = new Map((await Param.all(cache)).map((p) => [p.id, p]));
const gvp = null;
const show = (id) => { const p = params.get(id); return p ? `${id}: type=${p.type?.fullName ?? p.typeChar} members=${p.isMembers} defInt=${p.defaultInt} defStr=${p.defaultString}` : `${id}: (no def)`; };
console.log("NPC param defs:"); for (const id of [26, 46, 50, 509, 510, 1361, 2312, 190, 1799, 1178, 97, 518, 3, 4, 5, 8, 10, 12, 14, 65, 0, 1, 2]) console.log(" ", show(id));
const npcs = await NPC.all(cache);
const structs = new Map((await Struct.all(cache)).map((s) => [s.id, s]));
const enums = new Map((await Enum.all(cache)).map((e) => [e.id, e]));
const g = npcs.find((n) => n.id === 2215);
console.log("graardor p50/p46/p26/p1361:", g.params.get(50), g.params.get(46), g.params.get(26), g.params.get(1361));
for (const pid of [50, 46, 26]) {
  const vals = new Set(npcs.map((n) => n.params.get(pid)).filter((v) => v !== undefined));
  const inStruct = [...vals].filter((v) => structs.has(v)).length, inEnum = [...vals].filter((v) => enums.has(v)).length;
  console.log(`param ${pid}: distinct values ${vals.size}; of which are struct ids ${inStruct}, enum ids ${inEnum}; sample`, [...vals].slice(0, 8));
}
// Look at a few structs referenced by param 50 (slayer-ish?)
const ex = npcs.filter((n) => n.name === "Abyssal demon" || n.name === "Cave kraken" || n.name==="Gargoyle");
for (const n of ex) { const v = n.params.get(50), v46 = n.params.get(46); console.log(n.name, n.id, "p50", v, structs.get(v) && Object.fromEntries(structs.get(v).params), "p46", v46, structs.get(v46) && Object.fromEntries(structs.get(v46).params)); }
