import { describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { createDatabase, populate } from "./db.js";
import { buildMaps, parseLocations, parseTerrain, unpackPlacements } from "./maps.js";
import { EMPTY_TABLES } from "./tables.js";

const REGION = 50 * 256 + 50;

/** Every tile empty, except the first two: one with a stored height, overlay and settings, one with an underlay. */
function terrainFile(): Uint8Array {
  const bytes = [
    0, 14, 0, 6, /* overlay 5, shape 3, rotation 0 */ 0, 51, /* settings 2 */ 0, 1, 10, /* height 10 */
    0, 83, 0, 1, 1, /* underlay 1, height "1" meaning 0 */
  ];
  for (let tile = 2; tile < 4 * 64 * 64; tile++) bytes.push(0, 0);
  return Uint8Array.from([...bytes, 0]);
}

/** Object 3 twice (at 1,2 on plane 0 and 3,4 on plane 1), then object 40000. */
function locationsFile(): Uint8Array {
  const position = (x: number, y: number, plane: number) => (plane << 12) | (x << 6) | y;
  const smart = (value: number) => (value < 128 ? [value] : [(value + 32768) >> 8, (value + 32768) & 0xff]);
  const first = position(1, 2, 0);
  const second = position(3, 4, 1);
  return Uint8Array.from([
    ...smart(4), ...smart(first + 1), 10 << 2, ...smart(second - first + 1), (22 << 2) | 3, 0,
    255, 255, ...smart(40000 - 3 - 32767), ...smart(1), 0, 0,
    0,
  ]);
}

const files = { id: REGION, terrain: terrainFile(), locations: locationsFile() };

describe("map files", () => {
  it("reads placements in world coordinates, including ids past one step", () => {
    expect(parseLocations(files.locations, REGION)).toEqual([
      { id: 3, x: 3201, y: 3202, plane: 0, type: 10, orientation: 0 },
      { id: 3, x: 3203, y: 3204, plane: 1, type: 22, orientation: 3 },
      { id: 40000, x: 3200, y: 3200, plane: 0, type: 0, orientation: 0 },
    ]);
  });

  it("reads stored tiles and stacks the floors above them", () => {
    const [ground, above] = parseTerrain(files.terrain, REGION);
    expect([ground!.heights[0], ground!.overlays[0], ground!.shapes[0], ground!.settings[0], ground!.underlays[0]]).toEqual([-80, 5, 3, 2, null]);
    expect([ground!.heights[1], ground!.underlays[1], ground!.overlays[1]]).toEqual([0, 1, null]);
    expect(above!.heights[0]).toBe(-320);
    expect(ground!.heights).toHaveLength(4096);
  });

  it("generates the game's height where a ground tile stores none", () => {
    const [ground] = parseTerrain(files.terrain, REGION);
    // Values from RuneLite's HeightCalc for these two tiles.
    expect([ground!.heights[2], ground!.heights[4095]]).toEqual([-216, -320]);
  });

  it("indexes placements by object and skips the odd archive that is no region", async () => {
    const regions = Array.from({ length: 100 }, (_, i) => REGION + i);
    const maps = await buildMaps(regions, async (id) => (id === REGION ? { ...files } : id === REGION + 1 ? undefined : { id, terrain: terrainFile(), locations: Uint8Array.of(0) }));
    expect(maps.mapRegions).toHaveLength(99);
    expect(maps.mapRegions[0]).toMatchObject({ id: REGION, locationCount: 3 });
    expect(unpackPlacements(maps.objectLocations.find((o) => o.objectId === 3)!.data).map((p) => [p.x, p.plane])).toEqual([[3201, 0], [3203, 1]]);
  });

  it("refuses a cache whose map files no longer parse, so the previous data stays", async () => {
    await expect(buildMaps([1, 2, 3], async (id) => ({ id, terrain: Uint8Array.of(0, 9), locations: Uint8Array.of(0) }))).rejects.toThrow("3 of 3 map regions");
  });
});

describe("map routes", async () => {
  const maps = await buildMaps([REGION], async () => files);
  const db = createDatabase(":memory:");
  const object = { type: "object" as const, kind: "object" as const, data: {} };
  populate(db, [{ ...object, id: 3, name: "Tree" }, { ...object, id: 4, name: "Unused" }], [], { cacheId: "1" }, { ...EMPTY_TABLES, ...maps });
  const app = createApp(() => db);
  const get = async (path: string) => {
    const response = await app.request(path);
    return { status: response.status, body: (await response.json()) as Record<string, any> };
  };

  it("serves regions, their ground and their objects", async () => {
    const region = { id: REGION, x: 50, y: 50, baseX: 3200, baseY: 3200 };
    expect((await get("/map/regions")).body).toMatchObject({ total: 1, data: [{ ...region, locationCount: 3 }] });
    expect((await get(`/map/regions/${REGION}`)).body).toEqual({ ...region, locationCount: 3 });
    expect((await get(`/map/regions/${REGION}/terrain`)).body.planes).toHaveLength(4);
    expect((await get(`/map/regions/${REGION}/terrain?plane=2`)).body.planes).toMatchObject([{ plane: 2 }]);
    expect((await get(`/map/regions/${REGION}/locations?plane=1`)).body.locations).toMatchObject([{ id: 3, x: 3203 }]);
  });

  it("pages through where an object is placed", async () => {
    expect((await get("/objects/3/locations?limit=1&offset=1")).body).toEqual({ data: [{ x: 3203, y: 3204, plane: 1, type: 22, orientation: 3 }], total: 2, limit: 1, offset: 1 });
    expect((await get("/objects/4/locations")).body).toMatchObject({ data: [], total: 0 });
  });

  it("rejects unknown ids and bad planes", async () => {
    for (const path of ["/map/regions/1", "/map/regions/1/terrain", "/map/regions/1/locations", "/objects/9/locations"]) expect((await get(path)).status).toBe(404);
    for (const path of ["/map/regions/x", `/map/regions/${REGION}/terrain?plane=4`, "/objects/3/locations?limit=0"]) expect((await get(path)).status).toBe(400);
  });
});
