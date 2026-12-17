import { describe, expect, it } from "vitest";
import { diskStoreUrl, fetchCaches, pickLatestCache, type OpenRs2Cache } from "./openrs2.js";

const complete: OpenRs2Cache = {
  id: 2796,
  scope: "runescape",
  game: "oldschool",
  environment: "live",
  language: "en",
  timestamp: "2026-12-09T12:15:05Z",
  indexes: 25,
  valid_indexes: 25,
  groups: 121759,
  valid_groups: 121759,
  disk_store_valid: true,
  builds: [{ major: 243, minor: null }],
};

describe("pickLatestCache", () => {
  it("picks the highest id among complete live OSRS caches", () => {
    const newer = { ...complete, id: 2807 };
    expect(pickLatestCache([complete, newer, { ...complete, id: 2778 }])).toEqual(newer);
  });

  it("prefers a newer game build over a higher id, since ids follow import order", () => {
    const lateImportOfOldBuild = { ...complete, id: 2900, builds: [{ major: 200, minor: null }] };
    expect(pickLatestCache([complete, lateImportOfOldBuild])).toEqual(complete);
  });

  it("breaks a tie on build by the higher id", () => {
    const sameBuild = { ...complete, id: 2797 };
    expect(pickLatestCache([sameBuild, complete])).toEqual(sameBuild);
  });

  it("skips a newer cache whose upload is still incomplete", () => {
    const uploading = { ...complete, id: 2810, valid_groups: 100 };
    expect(pickLatestCache([complete, uploading])).toEqual(complete);
  });

  it("ignores other games, environments, languages and invalid disk stores", () => {
    const others = [
      { ...complete, id: 3000, game: "runescape" },
      { ...complete, id: 3001, environment: "beta" },
      { ...complete, id: 3002, language: "de" },
      { ...complete, id: 3003, disk_store_valid: false },
    ];
    expect(pickLatestCache([complete, ...others])).toEqual(complete);
  });

  it("returns undefined when nothing qualifies", () => {
    expect(pickLatestCache([])).toBeUndefined();
  });
});

describe("diskStoreUrl", () => {
  it("builds the OpenRS2 disk.zip url", () => {
    expect(diskStoreUrl(complete)).toBe("https://archive.openrs2.org/caches/runescape/2796/disk.zip");
  });
});

describe("fetchCaches", () => {
  it("throws on a non-OK response", async () => {
    const failing = (async () => new Response("nope", { status: 503 })) as typeof fetch;
    await expect(fetchCaches("https://example.test/caches.json", failing)).rejects.toThrow("503");
  });

  it("returns the parsed list and identifies itself", async () => {
    let userAgent: string | null = null;
    const ok = (async (_url: unknown, init?: RequestInit) => {
      userAgent = new Headers(init?.headers).get("User-Agent");
      return new Response(JSON.stringify([complete]));
    }) as typeof fetch;
    await expect(fetchCaches("https://example.test/caches.json", ok)).resolves.toEqual([complete]);
    expect(userAgent).toContain("osrs-api");
  });
});
