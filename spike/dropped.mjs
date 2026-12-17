import { loadCache } from "@abextm/cache2/node";
const cache = await loadCache("data/cache/cache");
for (const [name, arch] of [["enum", 8], ["param", 11], ["struct", 34], ["dbtable", 39], ["obj", 6], ["npc", 9], ["item", 10]]) {
  const ad = await cache.getArchive(2, arch);
  const dropped = [...ad.getFiles().values()].filter(v => !(v.data.length > 1 && v.data[0] != 0));
  const lens = new Map(); let bigger = 0; const examples = [];
  for (const f of dropped) { const k = f.data.length + ":" + f.data[0]; lens.set(k, (lens.get(k) || 0) + 1); if (f.data.length > 1) { bigger++; if (examples.length < 3) examples.push({ id: f.id, hex: Buffer.from(f.data.slice(0, 24)).toString("hex") }); } }
  console.log(name.padEnd(8), "dropped", dropped.length, "len:firstbyte", [...lens].slice(0, 6).map(([k, v]) => k + "×" + v).join(" "), "| >1 byte:", bigger, JSON.stringify(examples));
}
