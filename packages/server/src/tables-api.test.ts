import { describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { createDatabase, populate } from "./db.js";
import { fixtureTables } from "./testing/fixtures.js";

const db = createDatabase(":memory:");
populate(db, [], [], { cacheId: "1" }, fixtureTables);
const app = createApp(() => db);

async function get(path: string) {
  const response = await app.request(path);
  return { status: response.status, body: (await response.json()) as Record<string, any> };
}

describe("enums", () => {
  it("lists summaries without the entries", async () => {
    const { body } = await get("/enums");
    expect(body).toEqual({
      data: [
        { id: 1, keyType: "int", valueType: "item", size: 2 },
        { id: 2, keyType: "int", valueType: "string", size: 3 },
        { id: 3, keyType: "item", valueType: "int", size: 0 },
      ],
      total: 3,
      limit: 50,
      offset: 0,
    });
  });

  it("filters by key and value type, and pages", async () => {
    expect((await get("/enums?keyType=int")).body.data.map((e: { id: number }) => e.id)).toEqual([1, 2]);
    expect((await get("/enums?keyType=int&valueType=string")).body.total).toBe(1);
    expect((await get("/enums?keyType=nothing")).body).toMatchObject({ data: [], total: 0 });
    const page = (await get("/enums?limit=1&offset=1")).body;
    expect(page.data.map((e: { id: number }) => e.id)).toEqual([2]);
    expect(page.total).toBe(3);
  });

  it("adds the values in key order when asked", async () => {
    const { body } = await get("/enums?include=values");
    expect(body.data.map((e: { values: unknown[] }) => e.values)).toEqual([[4151, 995], ["Attack", "Defence", "Prayer"], []]);
    expect((await get("/enums?include=entries")).status).toBe(400);
  });

  it("returns the entries as key/value pairs with the default", async () => {
    const { body } = await get("/enums/2");
    expect(body).toEqual({
      id: 2,
      keyType: "int",
      valueType: "string",
      size: 3,
      defaultValue: "",
      entries: [{ key: 0, value: "Attack" }, { key: 1, value: "Defence" }, { key: 5, value: "Prayer" }],
    });
  });

  it("answers 404 for a missing id and 400 for a bad one", async () => {
    expect(await get("/enums/99")).toEqual({ status: 404, body: { error: "No enum with id 99" } });
    expect((await get("/enums/x")).status).toBe(400);
    expect((await get("/enums/-1")).status).toBe(400);
    expect((await get("/enums?limit=0")).status).toBe(400);
  });
});

describe("structs", () => {
  it("lists how many params each one sets", async () => {
    const { body } = await get("/structs");
    expect(body.data).toEqual([{ id: 10, paramCount: 2 }, { id: 11, paramCount: 1 }, { id: 12, paramCount: 0 }]);
  });

  it("finds the structs that set a given param", async () => {
    expect((await get("/structs?param=2")).body.data.map((s: { id: number }) => s.id)).toEqual([10, 11]);
    expect((await get("/structs?param=1")).body).toMatchObject({ total: 1 });
    expect((await get("/structs?param=77")).body.total).toBe(0);
    expect((await get("/structs?param=x")).status).toBe(400);
  });

  it("types each param value from the param's definition", async () => {
    const { body } = await get("/structs/10");
    expect(body).toEqual({
      id: 10,
      params: [{ id: 1, type: "string", value: "Regular" }, { id: 2, type: "int", value: 7 }],
    });
  });

  it("returns an empty struct and 404s a missing one", async () => {
    expect((await get("/structs/12")).body).toEqual({ id: 12, params: [] });
    expect((await get("/structs/99")).status).toBe(404);
  });
});

describe("params", () => {
  it("lists definitions with their defaults and the members flag", async () => {
    const { body } = await get("/params");
    expect(body.data).toEqual([
      { id: 1, type: "string", members: false, defaultValue: null },
      { id: 2, type: "int", members: true, defaultValue: 0 },
      { id: 3, type: "item", members: true, defaultValue: -1 },
    ]);
  });

  it("filters by type and gets one by id", async () => {
    expect((await get("/params?type=item")).body.data.map((p: { id: number }) => p.id)).toEqual([3]);
    expect((await get("/params/2")).body).toEqual({ id: 2, type: "int", members: true, defaultValue: 0 });
    expect((await get("/params/99")).status).toBe(404);
  });
});

describe("sprites", () => {
  it("lists size and frame count without the image data", async () => {
    const { body } = await get("/sprites");
    expect(body.data).toEqual([
      { id: 0, name: "stats_icon,0", width: 2, height: 2, frames: 1 },
      { id: 1, name: "map_dot,0", width: 1, height: 1, frames: 2 },
      { id: 2, name: null, width: 1, height: 1, frames: 1 },
    ]);
    expect(body.total).toBe(3);
  });

  it("finds sprites by exact name or by part of it, ignoring case", async () => {
    expect((await get("/sprites?name=MAP_DOT,0")).body.data.map((s: { id: number }) => s.id)).toEqual([1]);
    expect((await get("/sprites?q=icon")).body.data.map((s: { id: number }) => s.id)).toEqual([0]);
    expect((await get("/sprites?q=%25")).body.total).toBe(0);
    expect((await get("/sprites?q=zzz")).body.total).toBe(0);
  });

  it("gets one sprite and 404s a missing or invalid one", async () => {
    expect((await get("/sprites/1")).body).toEqual({ id: 1, name: "map_dot,0", width: 1, height: 1, frames: 2 });
    expect((await get("/sprites/99")).status).toBe(404);
    expect((await get("/sprites/x")).status).toBe(400);
  });

  it("serves a frame as the stored PNG", async () => {
    const response = await app.request("/sprites/1/1.png");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/png");
    const bytes = Buffer.from(await response.arrayBuffer());
    expect(bytes.equals(Buffer.from(fixtureTables.sprites[1]!.frames[1]!))).toBe(true);
  });

  it("revalidates an image with its ETag", async () => {
    const first = await app.request("/sprites/0/0.png");
    expect(first.headers.get("Cache-Control")).toBe("public, max-age=300");
    const again = await app.request("/sprites/0/0.png", { headers: { "If-None-Match": first.headers.get("ETag")! } });
    expect(again.status).toBe(304);
  });

  it("answers 404 JSON for a frame or sprite that does not exist", async () => {
    expect(await get("/sprites/1/2.png")).toEqual({ status: 404, body: { error: "No frame 2 of sprite 1" } });
    expect((await get("/sprites/99/0.png")).status).toBe(404);
  });

  it("only matches frame names that are a number and .png", async () => {
    for (const path of ["/sprites/1/0", "/sprites/1/abc.png", "/sprites/1/0.jpg"]) {
      expect((await app.request(path)).status).toBe(404);
    }
  });
});

describe("caching", () => {
  it.each(["/enums", "/enums/1", "/structs", "/structs/10", "/params", "/params/1", "/sprites", "/sprites/0"])("%s carries an ETag and Cache-Control", async (path) => {
    const response = await app.request(path);
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=300");
    const etag = response.headers.get("ETag")!;
    expect((await app.request(path, { headers: { "If-None-Match": etag } })).status).toBe(304);
  });
});

describe("database tables and rows", () => {
  it("lists tables by name and shows their columns", async () => {
    expect((await get("/dbtables?name=QUEST")).body.data).toEqual([{ id: 0, name: "quest", rowCount: 2 }]);
    expect((await get("/dbtables?q=slay")).body.total).toBe(1);
    expect((await get("/dbtables/0")).body.columns[0].name).toBe("displayname");
  });

  it("returns whole rows, filtered by table, including table 0", async () => {
    const { body } = await get("/dbrows?table=0");
    expect(body.data.map((row: { id: number }) => row.id)).toEqual([100, 101]);
    expect(body.data[0].columns[0].values).toEqual([["Cook's Assistant"]]);
    expect((await get("/dbrows?name=slayer_bats")).body.total).toBe(1);
    expect((await get("/dbrows?q=YER_BA")).body.total).toBe(1);
    expect((await get("/dbrows?q=YER_BA&table=0")).body.total).toBe(0);
    expect((await get("/dbrows?q=%25")).body.total).toBe(0);
    expect((await get("/dbrows/200")).body).toMatchObject({ tableId: 5, columns: [{ values: [[8, 35], [4, 30]] }] });
  });

  it("rejects bad input and unknown ids", async () => {
    expect((await get("/dbrows?table=quest")).status).toBe(400);
    expect((await get("/dbrows/1")).status).toBe(404);
    expect((await get("/dbtables/x")).status).toBe(400);
  });
});
