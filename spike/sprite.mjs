import { loadCache, Sprites } from "@abextm/cache2/node";
import { deflateSync } from "node:zlib"; import { writeFileSync } from "node:fs";
const cache = await loadCache("data/cache/cache");
const all = await Sprites.all(cache);
const s = all.find((x) => x.sprites.length && x.sprites[0].pixelsWidth > 20) ?? all[0];
const sp = s.sprites[0]; const w = sp.pixelsWidth, h = sp.pixelsHeight; const data = new Uint8Array(w * h * 4);
for (let i = 0; i < w * h; i++) { const rgb = s.palette[sp.pixels[i]]; data[i*4] = rgb >>> 16; data[i*4+1] = (rgb >> 8) & 255; data[i*4+2] = rgb & 255; data[i*4+3] = rgb === 0 ? 0 : 255; }
const img = { width: w, height: h, data };
console.log("sprite id", s.id, "frames", s.sprites.length, "size", img.width, "x", img.height, "bytes", img.data.length);
// minimal PNG writer
const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
const raw = Buffer.alloc((img.width * 4 + 1) * img.height); for (let y = 0; y < img.height; y++) { raw[y * (img.width * 4 + 1)] = 0; Buffer.from(img.data.buffer, img.data.byteOffset + y * img.width * 4, img.width * 4).copy(raw, y * (img.width * 4 + 1) + 1); }
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(img.width, 0); ihdr.writeUInt32BE(img.height, 4); ihdr[8] = 8; ihdr[9] = 6;
writeFileSync("data/sprite.png", Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]));
console.log("wrote data/sprite.png");
