import { loadCache, Obj } from "@abextm/cache2/node";
const cache = await loadCache("data/cache/cache");
const objs = new Map((await Obj.all(cache)).map((o) => [o.id, o]));
function parseLocs(b) {
  let p = 0; const u8 = () => b[p++]; const sm = () => { if (b[p] < 128) return u8(); const v = (b[p] << 8 | b[p + 1]) - 32768; p += 2; return v; };
  const out = []; let id = -1;
  for (;;) { if (p >= b.length) throw new Error('eof'); let off = 0, s; while ((s = sm()) === 32767) off += 32767; off += s; if (off === 0) break; id += off; let pos = 0;
    for (;;) { if (p >= b.length) throw new Error('eof'); const po = sm(); if (po === 0) break; pos += po - 1; const a = u8(); out.push({ id, x: (pos >> 6) & 63, y: pos & 63, plane: (pos >> 12) & 3, type: a >> 2, rot: a & 3 }); } }
  return out;
}
const reg = 12850; const ad = await cache.getArchive(5, reg); ad.getDecryptedData();
const locs = parseLocs(ad.getFile(1).data);
const known = locs.filter((l) => objs.has(l.id)).length;
console.log(`Lumbridge region ${reg}: ${locs.length} placements, ${known} ids found in cache objs (${(100 * known / locs.length).toFixed(1)}%)`);
const cnt = new Map(); for (const l of locs) { const n = objs.get(l.id)?.name ?? "?"; cnt.set(n, (cnt.get(n) || 0) + 1); }
console.log([...cnt].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([n, c]) => `${n}:${c}`).join(", "));
// scan all regions, releasing memory per region
let malformed = 0, total = 0, bad = 0, nonTrivial = [0, 0, 0], regions = 0, t0 = Date.now(), maxHeap = 0;
for (const id of await cache.getArchives(5)) { const a = await cache.getArchive(5, id); a.getDecryptedData(); regions++;
  try { const l = parseLocs(a.getFile(1).data); total += l.length; bad += l.filter((x) => !objs.has(x.id)).length; } catch (e) { malformed++; if (malformed <= 3) console.log('malformed region', id, 'len', a.getFile(1).data.length, e.message); }
  [2, 3, 4].forEach((i, k) => { if (a.getFile(i).data.length > 2) nonTrivial[k]++; });
  a.decryptedData = undefined; for (const f of a.files.values()) f.data = new Uint8Array(0); a.compressedData = new Uint8Array(0);
  if (regions % 500 === 0) { maxHeap = Math.max(maxHeap, process.memoryUsage().heapUsed); } }
console.log(`all ${regions} regions: ${total} loc placements, ${bad} with unknown id; malformed regions: ${malformed}; regions with non-trivial file2/3/4:`, nonTrivial.join("/"), `in ${Date.now() - t0}ms; max heap sampled MB`, Math.round(maxHeap / 1e6));
