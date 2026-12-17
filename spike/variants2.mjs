import { loadCache, NPC, Item, Obj } from "@abextm/cache2/node";
const cache = await loadCache("data/cache/cache");
const npcs = await NPC.all(cache), items = await Item.all(cache), objs = await Obj.all(cache);

function shellStats(label, list) {
  const byId = new Map(list.map((e) => [e.id, e]));
  const shells = list.filter((e) => e.multiChildren?.length);
  let pairs = 0, missing = 0, selfRef = 0, none = 0, chains = 0, nameDiff = 0, oob = 0, noCtl = 0, both = 0;
  const children = new Set(); const sizes = new Map();
  for (const s of shells) {
    if (s.varbit < 0 && s.varp < 0) noCtl++; if (s.varbit >= 0 && s.varp >= 0) both++;
    if (s.oobChild >= 0) oob++;
    sizes.set(s.multiChildren.length, (sizes.get(s.multiChildren.length) || 0) + 1);
    s.multiChildren.forEach((c) => {
      if (c < 0) { none++; return; }
      pairs++; children.add(c);
      const t = byId.get(c);
      if (!t) { missing++; return; }
      if (c === s.id) selfRef++;
      if (t.multiChildren?.length) chains++;
      if (t.name !== s.name) nameDiff++;
    });
  }
  console.log(`\n== ${label}: shells ${shells.length}, child pairs ${pairs}, distinct children ${children.size}, "-1" slots ${none}`);
  console.log(`   missing targets ${missing}, self refs ${selfRef}, children that are shells (chains) ${chains}, child name != shell name ${nameDiff}`);
  console.log(`   shells with oobChild ${oob}, with neither varbit nor varp ${noCtl}, with both ${both}; list-length histogram top:`, [...sizes].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k}:${v}`).join(" "));
  const kidsAlsoNamed = [...children].filter((c) => byId.get(c)?.name && byId.get(c).name !== "null").length;
  console.log(`   children that are named: ${kidsAlsoNamed}/${children.size}; shells whose own name is null: ${shells.filter((s) => !s.name || s.name === "null").length}`);
  return { byId, shells, children };
}
const n = shellStats("NPC", npcs); shellStats("OBJ", objs);

console.log("\nexamples (NPC shells with a named shell and children):");
for (const s of n.shells.filter((x) => x.name && x.name !== "null").slice(0, 400)) { if (["Vorkath", "Zulrah", "Callisto", "Kalphite Queen", "Giant Mole", "Nightmare"].includes(s.name)) console.log(s.id, s.name, "ctl", s.varbit >= 0 ? `varbit ${s.varbit}` : `varp ${s.varp}`, "children", s.multiChildren.map((c) => `${c}:${n.byId.get(c)?.name ?? "-"}`).join(","), "oob", s.oobChild); }
console.log("a few random shells:"); for (const s of n.shells.filter((x) => x.name && x.name !== "null").filter((_, i) => i % 400 === 0).slice(0, 6)) console.log(" ", s.id, s.name, s.varbit >= 0 ? `varbit ${s.varbit}` : `varp ${s.varp}`, "->", s.multiChildren.map((c) => `${c}:${n.byId.get(c)?.name ?? "-"}`).join(", ").slice(0, 110), "oob", s.oobChild);

// ---- items
const byId = new Map(items.map((i) => [i.id, i]));
let noteRecip = 0, noteOneWay = 0, noteMissing = 0, phRecip = 0, phOneWay = 0, stackPairs = 0, stackMissing = 0;
for (const i of items) {
  if (i.noteLinkedItem >= 0) { const t = byId.get(i.noteLinkedItem); if (!t) noteMissing++; else if (t.noteLinkedItem === i.id) noteRecip++; else noteOneWay++; }
  if (i.placeholderLinkedItem >= 0) { const t = byId.get(i.placeholderLinkedItem); if (t && t.placeholderLinkedItem === i.id) phRecip++; else phOneWay++; }
  i.stackVariantItems.forEach((c, k) => { if (c > 0) { stackPairs++; if (!byId.has(c)) stackMissing++; } });
}
console.log(`\n== ITEMS: noteLinked reciprocal ${noteRecip}, one-way ${noteOneWay}, missing ${noteMissing}; placeholderLinked reciprocal ${phRecip}, one-way ${phOneWay}; stack variant pairs ${stackPairs} (missing ${stackMissing})`);
const noted = items.filter((i) => i.noteTemplate > 0), ph = items.filter((i) => i.placeholderTemplate > 0);
console.log("noted items:", noted.length, "of which linked item exists:", noted.filter((i) => byId.has(i.noteLinkedItem)).length, "| noteTemplate values:", [...new Set(noted.map((i) => i.noteTemplate))].join(","));
console.log("placeholders:", ph.length, "of which linked exists:", ph.filter((i) => byId.has(i.placeholderLinkedItem)).length, "| placeholderTemplate values:", [...new Set(ph.map((i) => i.placeholderTemplate))].join(","));
const coins = byId.get(995); console.log("coins stack variants:", coins.stackVariantItems.map((c, k) => `${c}@${coins.stackVariantQuantities[k]}`).join(" "));
console.log("noted2/noted3 used:", items.filter((i) => i.noted2 >= 0 || i.noted3 >= 0).length);
