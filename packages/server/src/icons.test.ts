import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { createDatabase, populate } from "./db.js";
import { staleIconsWarning } from "./icons.js";

const db = createDatabase(":memory:");
populate(db, [], [], { cacheId: "1" });
const imagesDir = await mkdtemp(join(tmpdir(), "images-"));
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
for (const [directory, id] of [["items", 4151], ["npcs", 3105], ["chatheads", 3105]] as const) {
  await mkdir(join(imagesDir, directory));
  await writeFile(join(imagesDir, directory, `${id}.png`), png);
}
const app = createApp(() => db, { imagesDir });
afterAll(() => rm(imagesDir, { recursive: true }));

describe("rendered images", () => {
  it("serves the rendered file, with revalidation", async () => {
    const response = await app.request("/items/4151/icon.png");
    expect(response.headers.get("Content-Type")).toBe("image/png");
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=300");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(png);
    const again = await app.request("/items/4151/icon.png", { headers: { "If-None-Match": response.headers.get("ETag")! } });
    expect(again.status).toBe(304);
  });

  it("serves NPC images and chatheads", async () => {
    for (const kind of ["image", "chathead"]) {
      const response = await app.request(`/npcs/3105/${kind}.png`);
      expect(new Uint8Array(await response.arrayBuffer())).toEqual(png);
      expect((await app.request(`/npcs/1/${kind}.png`)).status).toBe(404);
    }
  });

  it("is a 404 when the item has no icon or no renderer output exists", async () => {
    expect((await app.request("/items/1/icon.png")).status).toBe(404);
    expect((await createApp(() => db).request("/items/4151/icon.png")).status).toBe(404);
  });

  it("rejects ids that are not non-negative integers, so none can name another file", async () => {
    for (const id of ["-1", "1.5", "..%2F4151"]) expect((await app.request(`/items/${id}/icon.png`)).status).toBe(400);
  });

  it("needs the API key like other data", async () => {
    expect((await createApp(() => db, { imagesDir, apiKeys: ["k"] }).request("/items/4151/icon.png")).status).toBe(401);
  });
});

describe("outdated icon warning", () => {
  it("is silent when the renderer has never been used", async () => {
    expect(await staleIconsWarning(join(imagesDir, "missing"), "2")).toBeUndefined();
  });

  it("warns until the recorded cache matches the loaded one", async () => {
    expect(await staleIconsWarning(imagesDir, "2")).toContain("no record");
    await writeFile(join(imagesDir, ".cache-id"), "1");
    expect(await staleIconsWarning(imagesDir, "2")).toContain("are from cache 1, but cache 2 is loaded");
    expect(await staleIconsWarning(imagesDir, "1")).toBeUndefined();
  });
});
