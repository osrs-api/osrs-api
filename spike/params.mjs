import { loadCache, Item, NPC } from "@abextm/cache2/node";
const cache = await loadCache("data/cache/cache");
const items = await Item.all(cache);
const npcs = await NPC.all(cache);
const p = (n, id) => { const i = items.find(x => x.name === n && x.params.size && (id ? x.id===id : true)); console.log(n.padEnd(22), i?.id, JSON.stringify(Object.fromEntries(i.params)), "weight", i.weight); };
// wiki-known: Dragon scimitar stab 8 slash 67 crush -2 str 66 spd 4 (req 60 atk)
// Rune platebody def stab 82 slash 80 crush 72 magic -6 ranged 80, weight 9.9kg
// Bronze dagger atk stab 4 slash 2 crush -2 str 3 spd 4
// Twisted bow: ranged atk 70, ranged str 20, magic dmg? spd 5
p("Dragon scimitar"); p("Rune platebody"); p("Bronze dagger"); p("Twisted bow"); p("Abyssal whip");
// all param ids seen on items, with frequency
const freq = new Map();
for (const i of items) for (const k of i.params.keys()) freq.set(k, (freq.get(k)||0)+1);
console.log("top item param ids:", [...freq].sort((a,b)=>b[1]-a[1]).slice(0,30).map(([k,v])=>k+":"+v).join(" "));
const nf = new Map();
for (const n of npcs) for (const k of n.params.keys()) nf.set(k, (nf.get(k)||0)+1);
console.log("top npc param ids:", [...nf].sort((a,b)=>b[1]-a[1]).slice(0,25).map(([k,v])=>k+":"+v).join(" "));
const gr = npcs.find(n=>n.id===2215);
console.log("graardor params", JSON.stringify(Object.fromEntries(gr.params)));
