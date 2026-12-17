import { mkdtemp, mkdir, readdir, readlink, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OpenRs2Cache } from "./openrs2.js";
import { startUpdateLoop, updateOnce, type UpdateDeps, type UpdateOptions } from "./updater.js";

const cache = (id: number, overrides: Partial<OpenRs2Cache> = {}): OpenRs2Cache => ({
  id,
  scope: "runescape",
  game: "oldschool",
  environment: "live",
  language: "en",
  timestamp: null,
  indexes: 10,
  valid_indexes: 10,
  groups: 100,
  valid_groups: 100,
  disk_store_valid: true,
  ...overrides,
});

let dir: string;
let loaded: number | undefined;
let updatedCalls: number;
let calls: string[];

function deps(overrides: Partial<UpdateDeps> = {}): UpdateDeps {
  return {
    fetchCaches: async () => [cache(2806), cache(2807), cache(2808, { valid_groups: 99 })],
    download: async (url, file) => {
      calls.push(`download ${url}`);
      await writeFile(file, "zip");
    },
    extract: async (_zip, destination) => {
      calls.push("extract");
      await mkdir(destination, { recursive: true });
      await writeFile(join(destination, "main_file_cache.dat2"), "data");
    },
    load: async (_cacheDir, _db, id) => {
      calls.push(`load ${id}`);
      loaded = Number(id);
    },
    ...overrides,
  };
}

const options = (): UpdateOptions => ({
  dataDir: dir,
  databasePath: join(dir, "osrs.db"),
  currentCacheId: () => loaded,
  onUpdated: () => void updatedCalls++,
});

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "osrs-api-updater-"));
  loaded = undefined;
  updatedCalls = 0;
  calls = [];
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe("updateOnce", () => {
  it("adopts the newest complete revision, skipping one that is still uploading", async () => {
    expect(await updateOnce(options(), deps())).toBe("updated");
    expect(calls).toEqual(["download https://archive.openrs2.org/caches/runescape/2807/disk.zip", "extract", "load 2807"]);
    expect(updatedCalls).toBe(1);
  });

  it("points cache/current at the new revision and removes the old one and the zip", async () => {
    await mkdir(join(dir, "cache", "2800"), { recursive: true });
    await updateOnce(options(), deps());
    expect(await readlink(join(dir, "cache", "current"))).toBe("2807");
    expect((await readdir(join(dir, "cache"))).sort()).toEqual(["2807", "current"]);
  });

  it("does nothing when the loaded revision is already the newest", async () => {
    loaded = 2807;
    expect(await updateOnce(options(), deps())).toBe("up-to-date");
    expect(calls).toEqual([]);
  });

  it("never goes back to an older revision", async () => {
    loaded = 2900;
    expect(await updateOnce(options(), deps())).toBe("up-to-date");
  });

  it("waits when no complete revision exists", async () => {
    const incomplete = deps({ fetchCaches: async () => [cache(2808, { valid_groups: 1 })] });
    expect(await updateOnce(options(), incomplete)).toBe("no-complete-cache");
  });

  it("keeps the old data and leaves no files behind when the load fails", async () => {
    loaded = 2806;
    await mkdir(join(dir, "cache", "2806"), { recursive: true });
    const failing = deps({ load: async () => { throw new Error("decode failed"); } });
    await expect(updateOnce(options(), failing)).rejects.toThrow("decode failed");
    expect(updatedCalls).toBe(0);
    expect(await readdir(join(dir, "cache"))).toEqual(["2806"]);
  });

  it("leaves no files behind when the download fails", async () => {
    const failing = deps({ download: async () => { throw new Error("offline"); } });
    await expect(updateOnce(options(), failing)).rejects.toThrow("offline");
    expect(await readdir(join(dir, "cache"))).toEqual([]);
  });
});

describe("startUpdateLoop", () => {
  it("keeps checking after a failure", async () => {
    vi.useFakeTimers();
    try {
      let checks = 0;
      const flaky = deps({ fetchCaches: async () => { if (checks++ === 0) throw new Error("offline"); return []; } });
      const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
      const stop = startUpdateLoop(options(), 1000, flaky);
      await vi.advanceTimersByTimeAsync(2500);
      stop();
      expect(checks).toBe(3);
      quiet.mockRestore();
    } finally {
      vi.useRealTimers();
    }
  });
});
