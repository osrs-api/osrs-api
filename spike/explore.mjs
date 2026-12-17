import { loadCache, GameVal, NPC, Item } from "@abextm/cache2/node";
const cache = await loadCache("data/cache/cache");
const gv = await GameVal.all(cache);
for (const [gid, m] of gv) console.log("gameval group", gid, "entries", m.size, "sample", [...m.values()].slice(0,2).map(g=>g.name));
// names for whip params?
const params = gv.get(4) ?? gv.get(8);
const items = await Item.all(cache);
console.log("whip gameval:", await GameVal.nameFor(cache, items.find(i=>i.id===4151)));
const npcs = await NPC.all(cache);
console.log("vorkath ids:", npcs.filter(n=>n.name==="Vorkath").map(n=>({id:n.id,hp:n.hitpoints,cl:n.combatLevel,ops:JSON.stringify(n.ops)})));
const zul = npcs.find(n=>n.id===2042);
console.log("zulrah params:", Object.fromEntries(zul.params), "multiChildren", zul.multiChildren?.length);
