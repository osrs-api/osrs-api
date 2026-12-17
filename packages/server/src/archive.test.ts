import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { createWriteStream } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import yazl from "yazl";
import { downloadFile, extractCache } from "./archive.js";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "osrs-api-archive-"));
});
afterEach(() => rm(dir, { recursive: true, force: true }));

async function makeZip(entries: Record<string, string>): Promise<string> {
  const zip = new yazl.ZipFile();
  for (const [name, content] of Object.entries(entries)) zip.addBuffer(Buffer.from(content), name);
  zip.end();
  const path = join(dir, "test.zip");
  await pipeline(zip.outputStream, createWriteStream(path));
  return path;
}

describe("extractCache", () => {
  it("writes the cache files flat, dropping the cache/ prefix and anything nested", async () => {
    const zip = await makeZip({
      "cache/main_file_cache.dat2": "data",
      "cache/main_file_cache.idx0": "index",
      "cache/nested/ignored.txt": "no",
      "keys.json": "[]",
    });
    await extractCache(zip, join(dir, "out"));
    expect((await readdir(join(dir, "out"))).sort()).toEqual(["keys.json", "main_file_cache.dat2", "main_file_cache.idx0"]);
    expect(await readFile(join(dir, "out", "main_file_cache.dat2"), "utf8")).toBe("data");
  });

  it("rejects a zip that holds no cache", async () => {
    await expect(extractCache(await makeZip({ "readme.txt": "hi" }), join(dir, "out"))).rejects.toThrow(/main_file_cache.dat2/);
  });

  it("rejects a file that is not a zip", async () => {
    await writeFile(join(dir, "bad.zip"), "not a zip");
    await expect(extractCache(join(dir, "bad.zip"), join(dir, "out"))).rejects.toThrow();
  });
});

describe("downloadFile", () => {
  it("saves the body and leaves no partial file", async () => {
    const fetchImpl = (async () => new Response("hello", { headers: { "content-length": "5" } })) as typeof fetch;
    await downloadFile("https://example.test/x.zip", join(dir, "x.zip"), fetchImpl);
    expect(await readdir(dir)).toEqual(["x.zip"]);
    expect(await readFile(join(dir, "x.zip"), "utf8")).toBe("hello");
  });

  it("fails on an error status, a truncated body, and leaves nothing behind", async () => {
    const notFound = (async () => new Response("no", { status: 404 })) as typeof fetch;
    await expect(downloadFile("https://example.test/x.zip", join(dir, "x.zip"), notFound)).rejects.toThrow(/404/);
    const truncated = (async () => new Response("hel", { headers: { "content-length": "5" } })) as typeof fetch;
    await expect(downloadFile("https://example.test/x.zip", join(dir, "x.zip"), truncated)).rejects.toThrow(/cut short/);
    expect(await readdir(dir)).toEqual([]);
  });
});
