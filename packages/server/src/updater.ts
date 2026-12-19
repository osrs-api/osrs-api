import { execFile } from "node:child_process";
import { mkdir, readdir, rename, rm, symlink } from "node:fs/promises";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { downloadFile, extractCache } from "./archive.js";
import { diskStoreUrl, fetchCaches, isNewer, pickLatestCache, revisionOf, type OpenRs2Cache, type Revision } from "./openrs2.js";

export interface UpdateDeps {
  fetchCaches: () => Promise<OpenRs2Cache[]>;
  download: (url: string, file: string) => Promise<void>;
  extract: (zipPath: string, destDir: string) => Promise<void>;
  load: (cacheDir: string, databasePath: string, cacheId: string, build: string) => Promise<void>;
}

export interface UpdateOptions {
  dataDir: string;
  databasePath: string;
  currentRevision: () => Revision | undefined;
  onUpdated: () => void;
  onCheck: (status: UpdateStatus) => void;
}

export type UpdateResult = "no-complete-cache" | "up-to-date" | "updated";

/** Shown by /revision: `lastCheckedAt`, `lastCheckResult` (an UpdateResult or "failed") and, after a failure, `lastError`. */
export type UpdateStatus = Record<string, string>;

const loaderScript = fileURLToPath(new URL(`./load${extname(fileURLToPath(import.meta.url))}`, import.meta.url));

/** The loader's live data peaks near 350 MB. Left uncapped, Node lets garbage pile up and an 1 GB container is not enough. */
const LOADER_HEAP_MB = 450;

/** A process killed by SIGKILL leaves no error output, and in a container that almost always means the memory limit. */
export function describeLoaderFailure(error: { message: string; signal?: string | null }, stderr: string): string {
  if (stderr.includes("JavaScript heap out of memory")) {
    return `Loader failed: the decoded cache no longer fits in its ${LOADER_HEAP_MB} MB heap limit; raise LOADER_HEAP_MB in updater.ts`;
  }
  const killed = error.signal ? ` (killed by ${error.signal}${error.signal === "SIGKILL" ? ", usually out of memory" : ""})` : "";
  return `Loader failed${killed}: ${stderr.trim().split("\n").slice(-5).join("\n") || error.message}`;
}

/** Decoding runs in a child process so its ~900 MB working set is returned to the OS and the server never stalls. */
function runLoader(cacheDir: string, databasePath: string, cacheId: string, build: string): Promise<void> {
  // The small young generation takes about 100 MB off the loader's peak.
  const args = ["--no-warnings", `--max-old-space-size=${LOADER_HEAP_MB}`, "--max-semi-space-size=16", ...process.execArgv, loaderScript, cacheDir, databasePath, cacheId, build];
  return new Promise((resolve, reject) => {
    execFile(process.execPath, args, { maxBuffer: 10 * 1024 * 1024 }, (error, _stdout, stderr) => {
      if (!error) return resolve();
      reject(new Error(describeLoaderFailure(error, stderr)));
    });
  });
}

export const realDeps: UpdateDeps = {
  fetchCaches: () => fetchCaches(),
  download: (url, file) => downloadFile(url, file),
  extract: extractCache,
  load: runLoader,
};

async function pointCurrentAt(cacheRoot: string, cacheId: string): Promise<void> {
  const link = join(cacheRoot, "current");
  await rm(`${link}.tmp`, { force: true });
  await symlink(cacheId, `${link}.tmp`);
  await rename(`${link}.tmp`, link);
}

async function removeOtherRevisions(cacheRoot: string, keep: string): Promise<void> {
  for (const entry of await readdir(cacheRoot)) {
    if (entry !== keep && entry !== "current") await rm(join(cacheRoot, entry), { recursive: true, force: true });
  }
}

/**
 * Adopts the newest complete OpenRS2 revision if it is newer than the one loaded. The live database is only
 * replaced (by an atomic rename) after the whole revision has downloaded, extracted and decoded, so any
 * failure leaves the last good data serving.
 */
export async function updateOnce(options: UpdateOptions, deps: UpdateDeps = realDeps): Promise<UpdateResult> {
  const latest = pickLatestCache(await deps.fetchCaches());
  if (!latest) return "no-complete-cache";
  const revision = revisionOf(latest);
  const current = options.currentRevision();
  if (current && !isNewer(revision, current)) return "up-to-date";

  const id = String(latest.id);
  const cacheRoot = join(options.dataDir, "cache");
  const zipPath = join(cacheRoot, `${id}.zip`);
  const revisionDir = join(cacheRoot, id);
  const partialDir = `${revisionDir}.partial`;

  await mkdir(cacheRoot, { recursive: true });
  await rm(partialDir, { recursive: true, force: true });
  try {
    console.log(`Updating to OpenRS2 cache ${id}, build ${revision.build}${current ? ` (was ${current.id}, build ${current.build})` : ""}`);
    await deps.download(diskStoreUrl(latest), zipPath);
    await deps.extract(zipPath, partialDir);
    await rm(revisionDir, { recursive: true, force: true });
    await rename(partialDir, revisionDir);
    await deps.load(revisionDir, options.databasePath, id, String(revision.build));
  } catch (error) {
    await rm(revisionDir, { recursive: true, force: true });
    throw error;
  } finally {
    await rm(zipPath, { force: true });
    await rm(partialDir, { recursive: true, force: true });
  }
  await pointCurrentAt(cacheRoot, id);
  options.onUpdated();
  await removeOtherRevisions(cacheRoot, id);
  return "updated";
}

const RETRY_AFTER_FAILURE_MS = 10 * 60 * 1000;

/** Checks now and then every `intervalMs`, waiting for each run to finish; a failed run is logged and retried sooner. */
export function startUpdateLoop(options: UpdateOptions, intervalMs: number, deps: UpdateDeps = realDeps): () => void {
  let timer: NodeJS.Timeout | undefined;
  let stopped = false;
  const run = async () => {
    let delay = intervalMs;
    try {
      const result = await updateOnce(options, deps);
      console.log(`Update check: ${result}`);
      options.onCheck({ lastCheckedAt: new Date().toISOString(), lastCheckResult: result });
    } catch (error) {
      console.error("Update failed, still serving the previous data:", error);
      const message = error instanceof Error ? error.message : String(error);
      options.onCheck({ lastCheckedAt: new Date().toISOString(), lastCheckResult: "failed", lastError: message.split("\n")[0]!.slice(0, 200) });
      delay = Math.min(intervalMs, RETRY_AFTER_FAILURE_MS);
    }
    if (!stopped) timer = setTimeout(run, delay);
  };
  void run();
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
