import { mkdtemp, mkdir, readdir, readlink, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OpenRs2Cache } from "./openrs2.js";
import { describeLoaderFailure, startUpdateLoop, updateOnce, type UpdateDeps, type UpdateOptions, type UpdateStatus } from "./updater.js";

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
  builds: [{ major: 243, minor: null }],
  ...overrides,
});

let dir: string;
let loaded: { id: number; build: number } | undefined;
let updatedCalls: number;
let calls: string[];
let checks: UpdateStatus[];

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
    load: async (_cacheDir, _db, id, build) => {
      calls.push(`load ${id} build ${build}`);
      loaded = { id: Number(id), build: Number(build) };
    },
    ...overrides,
  };
}

const options = (): UpdateOptions => ({
  dataDir: dir,
  databasePath: join(dir, "osrs.db"),
  currentRevision: () => loaded,
  onUpdated: () => void updatedCalls++,
  onCheck: (status) => void checks.push(status),
});

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "osrs-api-updater-"));
  loaded = undefined;
  updatedCalls = 0;
  calls = [];
  checks = [];
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe("updateOnce", () => {
  it("adopts the newest complete revision, skipping one that is still uploading", async () => {
    expect(await updateOnce(options(), deps())).toBe("updated");
    expect(calls).toEqual(["download https://archive.openrs2.org/caches/runescape/2807/disk.zip", "extract", "load 2807 build 243"]);
    expect(updatedCalls).toBe(1);
  });

  it("points cache/current at the new revision and removes the old one and the zip", async () => {
    await mkdir(join(dir, "cache", "2800"), { recursive: true });
    await updateOnce(options(), deps());
    expect(await readlink(join(dir, "cache", "current"))).toBe("2807");
    expect((await readdir(join(dir, "cache"))).sort()).toEqual(["2807", "current"]);
  });

  it("does nothing when the loaded revision is already the newest", async () => {
    loaded = { id: 2807, build: 243 };
    expect(await updateOnce(options(), deps())).toBe("up-to-date");
    expect(calls).toEqual([]);
  });

  it("never goes back to an older game build, even when OpenRS2 gives it a higher id", async () => {
    loaded = { id: 2807, build: 243 };
    const lateImport = deps({ fetchCaches: async () => [cache(2807), cache(2900, { builds: [{ major: 200, minor: null }] })] });
    expect(await updateOnce(options(), lateImport)).toBe("up-to-date");
    expect(calls).toEqual([]);
  });

  it("prefers the newer game build over a higher id when choosing what to download", async () => {
    const lateImport = deps({ fetchCaches: async () => [cache(2807), cache(2900, { builds: [{ major: 200, minor: null }] })] });
    await updateOnce(options(), lateImport);
    expect(calls).toContain("load 2807 build 243");
  });

  it("moves to a newer build even if its id is lower", async () => {
    loaded = { id: 2900, build: 200 };
    expect(await updateOnce(options(), deps())).toBe("updated");
    expect(loaded).toEqual({ id: 2807, build: 243 });
  });

  it("treats a database with no recorded revision as needing a rebuild", async () => {
    loaded = undefined;
    expect(await updateOnce(options(), deps())).toBe("updated");
  });

  it("waits when no complete revision exists", async () => {
    const incomplete = deps({ fetchCaches: async () => [cache(2808, { valid_groups: 1 })] });
    expect(await updateOnce(options(), incomplete)).toBe("no-complete-cache");
  });

  it("keeps the old data and leaves no files behind when the load fails", async () => {
    loaded = { id: 2806, build: 243 };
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

describe("describeLoaderFailure", () => {
  it("says a SIGKILL probably means the memory limit, since the process leaves no output", () => {
    expect(describeLoaderFailure({ message: "Command failed: node load.js", signal: "SIGKILL" }, "")).toBe(
      "Loader failed (killed by SIGKILL, usually out of memory): Command failed: node load.js",
    );
  });

  it("names the heap limit when the loader hits it, since Node's native stack trace buries that line", () => {
    const stderr = ["FATAL ERROR: Reached heap limit Allocation failed - JavaScript heap out of memory", ...Array.from({ length: 12 }, (_, i) => `${i}: node::Abort()`)].join("\n");
    expect(describeLoaderFailure({ message: "Command failed", signal: "SIGABRT" }, stderr)).toContain("450 MB heap limit");
  });

  it("shows the last lines of the loader's own error output when there is any", () => {
    const stderr = ["a", "b", "c", "d", "e", "f", "TypeError: boom"].join("\n") + "\n";
    expect(describeLoaderFailure({ message: "Command failed", signal: null }, stderr)).toBe("Loader failed: c\nd\ne\nf\nTypeError: boom");
  });
});

describe("startUpdateLoop status", () => {
  const quietConsole = () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  };

  it("reports when each check ran and what it found", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-18T10:00:00Z") });
    quietConsole();
    try {
      loaded = { id: 2807, build: 243 };
      const stop = startUpdateLoop(options(), 1000, deps({ fetchCaches: async () => [cache(2807)] }));
      await vi.advanceTimersByTimeAsync(10);
      stop();
      expect(checks).toEqual([{ lastCheckedAt: "2026-12-18T10:00:00.000Z", lastCheckResult: "up-to-date" }]);
    } finally {
      vi.useRealTimers();
      vi.restoreAllMocks();
    }
  });

  it("reports a failure with a short message, and clears it after the next success", async () => {
    vi.useFakeTimers();
    quietConsole();
    try {
      let attempts = 0;
      const flaky = deps({
        fetchCaches: async () => {
          if (attempts++ === 0) throw new Error(`Loader failed: ${"x".repeat(500)}\nsecond line`);
          return [];
        },
      });
      const stop = startUpdateLoop(options(), 1000, flaky);
      await vi.advanceTimersByTimeAsync(1100);
      stop();
      expect(checks[0]).toMatchObject({ lastCheckResult: "failed" });
      expect(checks[0]!.lastError).toHaveLength(200);
      expect(checks[0]!.lastError).not.toContain("second line");
      expect(checks[1]).toEqual({ lastCheckedAt: expect.any(String), lastCheckResult: "no-complete-cache" });
    } finally {
      vi.useRealTimers();
      vi.restoreAllMocks();
    }
  });
});

describe("startUpdateLoop", () => {
  it("retries within minutes after a failure, then goes back to the normal interval", async () => {
    vi.useFakeTimers();
    try {
      let checks = 0;
      const flaky = deps({ fetchCaches: async () => { if (checks++ === 0) throw new Error("offline"); return []; } });
      const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
      const stop = startUpdateLoop(options(), 6 * 60 * 60 * 1000, flaky);
      await vi.advanceTimersByTimeAsync(9 * 60 * 1000);
      expect(checks).toBe(1);
      await vi.advanceTimersByTimeAsync(2 * 60 * 1000);
      expect(checks).toBe(2);
      await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
      expect(checks).toBe(2);
      stop();
      quiet.mockRestore();
    } finally {
      vi.useRealTimers();
    }
  });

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
