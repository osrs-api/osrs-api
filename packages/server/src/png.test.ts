import { inflateSync, crc32 } from "node:zlib";
import { describe, expect, it } from "vitest";
import { encodePng } from "./png.js";

interface Chunk {
  type: string;
  data: Buffer;
  crcOk: boolean;
}

function readChunks(png: Buffer): Chunk[] {
  const chunks: Chunk[] = [];
  for (let at = 8; at < png.length; ) {
    const length = png.readUInt32BE(at);
    const type = png.toString("ascii", at + 4, at + 8);
    const data = png.subarray(at + 8, at + 8 + length);
    const crcOk = png.readUInt32BE(at + 8 + length) === crc32(png.subarray(at + 4, at + 8 + length));
    chunks.push({ type, data, crcOk });
    at += 12 + length;
  }
  return chunks;
}

describe("encodePng", () => {
  const rgba = new Uint8Array([
    255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255,
    0, 0, 0, 0, 10, 20, 30, 128, 255, 255, 255, 255,
  ]);
  const png = Buffer.from(encodePng(3, 2, rgba));
  const chunks = readChunks(png);

  it("starts with the PNG signature and has the three chunks a decoder needs", () => {
    expect([...png.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(chunks.map((c) => c.type)).toEqual(["IHDR", "IDAT", "IEND"]);
    expect(chunks.every((c) => c.crcOk)).toBe(true);
  });

  it("returns an array that owns exactly its own bytes", () => {
    const image = encodePng(3, 2, rgba);
    expect(image.buffer.byteLength).toBe(image.byteLength);
  });

  it("records the size and an 8-bit RGBA format", () => {
    const header = chunks[0]!.data;
    expect([header.readUInt32BE(0), header.readUInt32BE(4)]).toEqual([3, 2]);
    expect([...header.subarray(8)]).toEqual([8, 6, 0, 0, 0]);
  });

  it("compresses the pixels so that they inflate back to the same rows", () => {
    const raw = inflateSync(chunks[1]!.data);
    expect(raw.length).toBe(2 * (1 + 12));
    expect([...raw.subarray(0, 1)]).toEqual([0]);
    expect([...raw.subarray(1, 13)]).toEqual([...rgba.subarray(0, 12)]);
    expect([...raw.subarray(14, 26)]).toEqual([...rgba.subarray(12, 24)]);
  });

  it("reads from the right place when the pixels are a view into a larger buffer", () => {
    const shared = new Uint8Array(40).fill(7);
    shared.set(rgba, 8);
    const view = encodePng(3, 2, shared.subarray(8, 32));
    expect(Buffer.from(view).equals(png)).toBe(true);
  });
});
