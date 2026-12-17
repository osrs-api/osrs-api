import { loadCache, Obj, NPC } from "@abextm/cache2/node";
import { gunzipSync } from "node:zlib";
const cache = await loadCache("data/cache/cache");
const ad = await cache.getArchive(5, 12850);
ad.getDecryptedData();
const files = [...ad.getFiles().values()];
for (const f of files) console.log("file", f.id, "len", f.data.length, "hex", Buffer.from(f.data.slice(0, 32)).toString("hex"));
// brute: does any file contain known cow NPC ids as plausible little-endian/ varint? skip; instead check file ids for other regions
let hist = new Map();
for (const id of (await cache.getArchives(5)).slice(0, 300)) { const a = await cache.getArchive(5, id); a.getDecryptedData(); const k = [...a.getFiles().values()].map((f) => `${f.id}:${f.data.length > 0 ? "y" : "0"}`).join(","); hist.set(k, (hist.get(k) || 0) + 1); }
console.log([...hist].sort((a, b) => b[1] - a[1]).slice(0, 5));
