import { loadCache, Enum, Param, Struct, Item, NPC, Obj, DBRow, DBTable } from "@abextm/cache2/node";
const cache = await loadCache("data/cache/cache");
for (const [name, cls, arch] of [["enum", Enum, 8], ["param", Param, 11], ["struct", Struct, 34], ["item", Item, 10], ["npc", NPC, 9], ["obj", Obj, 6], ["dbrow", DBRow, 38], ["dbtable", DBTable, 39]]) {
  const ad = await cache.getArchive(2, arch);
  const dec = ad.getDecryptedData();
  const files = ad.getFiles();
  let empty = 0, nonEmpty = 0, bytes = 0;
  for (const f of files.values()) { f.data.length ? nonEmpty++ : empty++; bytes += f.data.length; }
  const all = await cls.all(cache);
  console.log(name.padEnd(8), "index files", files.size, "nonEmpty", nonEmpty, "empty", empty, "maxFile", ad.maxFile, "| all() returned", all.length, "| bytes", bytes);
}
