import { createWriteStream } from "node:fs";
import { mkdir, rename, rm, stat } from "node:fs/promises";
import { basename, join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import yauzl from "yauzl";
import { USER_AGENT } from "./openrs2.js";

const DOWNLOAD_TIMEOUT_MS = 30 * 60 * 1000;
const CACHE_DATA_FILE = "main_file_cache.dat2";

/** Streams to `<file>.part` and renames when complete, so a dropped connection never leaves a plausible-looking file. */
export async function downloadFile(url: string, file: string, fetchImpl: typeof fetch = fetch): Promise<void> {
  const response = await fetchImpl(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
  if (!response.ok || !response.body) throw new Error(`Download of ${url} returned ${response.status}`);
  const partial = `${file}.part`;
  try {
    await pipeline(Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0]), createWriteStream(partial));
    const expected = Number(response.headers.get("content-length"));
    if (expected && (await stat(partial)).size !== expected) throw new Error(`Download of ${url} was cut short`);
    await rename(partial, file);
  } catch (error) {
    await rm(partial, { force: true });
    throw error;
  }
}

/** Writes the zip's top-level files into `destDir`; anything nested is ignored, which also rules out path traversal. */
export function extractCache(zipPath: string, destDir: string): Promise<void> {
  return new Promise((resolve, reject) => {
    yauzl.open(zipPath, { lazyEntries: true }, (openError, zip) => {
      if (openError) return reject(openError);
      zip.on("error", reject);
      zip.on("end", () => {
        stat(join(destDir, CACHE_DATA_FILE)).then(() => resolve(), () => reject(new Error(`${zipPath} holds no ${CACHE_DATA_FILE}`)));
      });
      zip.on("entry", (entry: yauzl.Entry) => {
        const name = entry.fileName.replace(/^cache\//, "");
        if (name === "" || name !== basename(name) || name === "..") return zip.readEntry();
        zip.openReadStream(entry, (streamError, stream) => {
          if (streamError) return reject(streamError);
          pipeline(stream, createWriteStream(join(destDir, name))).then(() => zip.readEntry(), reject);
        });
      });
      mkdir(destDir, { recursive: true }).then(() => zip.readEntry(), reject);
    });
  });
}
