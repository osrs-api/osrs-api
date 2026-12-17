import { loadCache, hash } from "@abextm/cache2/node";
const cache = await loadCache("data/cache/cache");
const ids = await cache.getArchives(5);
console.log("idx5 archives", ids.length, "min", Math.min(...ids), "max", Math.max(...ids), "sample", ids.slice(0, 10));
let ok = 0, fail = 0, enc = 0; const sizes = [];
const fileCounts = new Map();
for (const id of ids.slice(0, 400)) {
  const ad = await cache.getArchive(5, id);
  fileCounts.set(ad.files.size, (fileCounts.get(ad.files.size) || 0) + 1);
  try { const d = ad.getDecryptedData(); ok++; sizes.push(d.length); } catch (e) { fail++; if (fail < 3) console.log("decode err", id, String(e.message).slice(0, 80)); }
}
console.log("first 400 archives: decoded", ok, "failed", fail, "| files-per-archive histogram", [...fileCounts].sort((a, b) => a[0] - b[0]).map(([k, v]) => `${k}:${v}`).join(" "));
// try named lookups for classic map names
const miss = []; let named = 0;
for (const nm of ["m50_50", "l50_50", "m49_53", "l49_53"]) { const a = await cache.getArchiveByName(5, nm); if (a) named++; else miss.push(nm); }
console.log("named map archives found:", named, "missing", miss.join(","));
// Peek: archive id → region guess for Lumbridge region (12850 = x50,y50)
for (const rid of [12850, 12342]) { const a = await cache.getArchive(5, rid); console.log("archive", rid, a ? `files ${a.files.size} sizes ${[...a.files.values()].map((f) => f.data.length).join(",")}` : "none"); }
