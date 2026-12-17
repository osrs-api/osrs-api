import { loadCache } from "@abextm/cache2/node";
const cache = await loadCache("data/cache/cache");
for (let i = 0; i <= 24; i++) {
  const idx = await cache.getIndex(i);
  if (!idx) { console.log("idx", i, "-"); continue; }
  const arch = await cache.getArchives(i);
  let files = 0, bytes = 0, named = 0, maxId = 0;
  for (const a of arch) {
    const ad = await cache.getArchive(i, a);
    if (!ad) continue;
    files += ad.files.size || 0; bytes += ad.compressedSize ?? ad.compressedData?.length ?? 0; if (ad.namehash) named++; maxId = Math.max(maxId, a);
  }
  console.log(`idx ${String(i).padStart(2)} archives ${String(arch.length).padStart(6)} files ${String(files).padStart(7)} named ${String(named).padStart(6)} MB ${(bytes/1e6).toFixed(1).padStart(6)} named-index=${idx.named}`);
}
console.log("--- idx2 config archives (id: files)");
const a2 = await cache.getArchives(2);
const out = [];
for (const a of a2) { const ad = await cache.getArchive(2, a); out.push(`${a}:${ad.files.size}`); }
console.log(out.join("  "));
