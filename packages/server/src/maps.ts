import { deflateRawSync, inflateRawSync } from "node:zlib";

export const REGION_SIZE = 64;
export const PLANES = 4;
const TILES_PER_PLANE = REGION_SIZE * REGION_SIZE;
/** x and y as big-endian u16, then plane, then type and orientation. */
export const PLACEMENT_BYTES = 6;
/** Some archives in the map index are not regions; far more than this means the format changed. */
const MAX_UNREADABLE_SHARE = 0.01;

export interface MapRegionRecord {
  id: number;
  locationCount: number;
  /** Deflated copies of the cache's two files, decoded per request. */
  terrain: Uint8Array;
  locations: Uint8Array;
}

export interface ObjectPlacements {
  objectId: number;
  data: Uint8Array;
}

export interface MapData {
  mapRegions: MapRegionRecord[];
  objectLocations: ObjectPlacements[];
}

export interface RegionFiles {
  id: number;
  terrain: Uint8Array;
  locations: Uint8Array;
}

export interface Location {
  id: number;
  x: number;
  y: number;
  plane: number;
  type: number;
  orientation: number;
}

export interface TerrainPlane {
  plane: number;
  heights: number[];
  underlays: (number | null)[];
  overlays: (number | null)[];
  shapes: number[];
  rotations: number[];
  settings: number[];
}

/** Copied out, because zlib's result is a view that keeps its whole working buffer alive. */
const deflate = (data: Uint8Array) => new Uint8Array(deflateRawSync(data));

export const regionPosition = (id: number) => ({ x: id >> 8, y: id & 0xff, baseX: (id >> 8) * REGION_SIZE, baseY: (id & 0xff) * REGION_SIZE });

function reader(data: Uint8Array) {
  let position = 0;
  const byte = (): number => {
    const value = data[position++];
    if (value === undefined) throw new RangeError("map data ends early");
    return value;
  };
  const short = () => (byte() << 8) | byte();
  /** One byte below 128, else two. */
  const smart = () => (data[position]! < 128 ? byte() : short() - 32768);
  return { byte, short, smart };
}

export function parseLocations(data: Uint8Array, regionId: number): Location[] {
  const { byte, smart } = reader(data);
  const { baseX, baseY } = regionPosition(regionId);
  const locations: Location[] = [];
  let id = -1;
  for (;;) {
    let offset = 0;
    let step: number;
    while ((step = smart()) === 32767) offset += step;
    offset += step;
    if (offset === 0) return locations;
    id += offset;
    let position = 0;
    for (let delta = smart(); delta !== 0; delta = smart()) {
      position += delta - 1;
      const attributes = byte();
      locations.push({
        id,
        x: baseX + ((position >> 6) & 63),
        y: baseY + (position & 63),
        plane: (position >> 12) & 3,
        type: attributes >> 2,
        orientation: attributes & 3,
      });
    }
  }
}

const COSINE = Array.from({ length: 2048 }, (_, angle) => Math.trunc(65536 * Math.cos((angle * Math.PI) / 1024)));

function noise(x: number, y: number): number {
  let n = (x + Math.imul(y, 57)) | 0;
  n ^= n << 13;
  return (((Math.imul(n, (Math.imul(Math.imul(n, n), 15731) + 789221) | 0) + 1376312589) & 0x7fffffff) >> 19) & 0xff;
}

function smoothedNoise(x: number, y: number): number {
  const corners = noise(x - 1, y - 1) + noise(x + 1, y - 1) + noise(x - 1, y + 1) + noise(x + 1, y + 1);
  const sides = noise(x - 1, y) + noise(x + 1, y) + noise(x, y - 1) + noise(x, y + 1);
  return Math.trunc(corners / 16) + Math.trunc(sides / 8) + Math.trunc(noise(x, y) / 4);
}

function interpolate(a: number, b: number, fraction: number, frequency: number): number {
  const weight = (65536 - COSINE[Math.trunc((fraction * 1024) / frequency)]!) >> 1;
  return (Math.imul(65536 - weight, a) >> 16) + (Math.imul(weight, b) >> 16);
}

function interpolatedNoise(x: number, y: number, frequency: number): number {
  const left = Math.trunc(x / frequency);
  const bottom = Math.trunc(y / frequency);
  const fx = x & (frequency - 1);
  const lower = interpolate(smoothedNoise(left, bottom), smoothedNoise(left + 1, bottom), fx, frequency);
  const upper = interpolate(smoothedNoise(left, bottom + 1), smoothedNoise(left + 1, bottom + 1), fx, frequency);
  return interpolate(lower, upper, y & (frequency - 1), frequency);
}

/** The ground height the game generates for tiles that store none (from RuneLite's HeightCalc, BSD-2-Clause). */
function generatedHeight(worldX: number, worldY: number): number {
  const x = worldX + 932731;
  const y = worldY + 556238;
  const sum = interpolatedNoise(x + 45365, y + 91923, 4) - 128
    + ((interpolatedNoise(x + 10294, y + 37821, 2) - 128) >> 1)
    + ((interpolatedNoise(x, y, 1) - 128) >> 2);
  return -Math.min(60, Math.max(10, Math.trunc(sum * 0.3) + 35)) * 8;
}

/** Tiles are indexed `x * 64 + y`. Heights are negative upwards, as in the game. */
export function parseTerrain(data: Uint8Array, regionId: number): TerrainPlane[] {
  const { byte, short } = reader(data);
  const { baseX, baseY } = regionPosition(regionId);
  const planes: TerrainPlane[] = [];
  for (let plane = 0; plane < PLANES; plane++) {
    const tiles: TerrainPlane = { plane, heights: [], underlays: [], overlays: [], shapes: [], rotations: [], settings: [] };
    for (let tile = 0; tile < TILES_PER_PLANE; tile++) {
      let height: number | undefined;
      let underlay: number | null = null;
      let overlay: number | null = null;
      let shape = 0;
      let rotation = 0;
      let settings = 0;
      for (let opcode = short(); opcode !== 0; opcode = short()) {
        if (opcode === 1) {
          height = byte();
          break;
        }
        if (opcode <= 49) {
          // Stored one higher, so that 0 can mean none.
          const stored = (short() << 16) >> 16;
          overlay = stored === 0 ? null : stored - 1;
          shape = Math.trunc((opcode - 2) / 4);
          rotation = (opcode - 2) & 3;
        } else if (opcode <= 81) {
          settings = opcode - 49;
        } else {
          underlay = opcode - 82;
        }
      }
      const below = planes[plane - 1]?.heights[tile];
      if (height === undefined) {
        tiles.heights.push(below === undefined ? generatedHeight(baseX + Math.trunc(tile / REGION_SIZE), baseY + (tile % REGION_SIZE)) : below - 240);
      } else {
        tiles.heights.push((below ?? 0) - (height === 1 ? 0 : height) * 8);
      }
      tiles.underlays.push(underlay);
      tiles.overlays.push(overlay);
      tiles.shapes.push(shape);
      tiles.rotations.push(rotation);
      tiles.settings.push(settings);
    }
    planes.push(tiles);
  }
  return planes;
}

export const readTerrain = (deflated: Uint8Array, regionId: number) => parseTerrain(inflateRawSync(deflated), regionId);
export const readLocations = (deflated: Uint8Array, regionId: number) => parseLocations(inflateRawSync(deflated), regionId);

export function unpackPlacements(data: Uint8Array): Omit<Location, "id">[] {
  const view = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  return Array.from({ length: view.length / PLACEMENT_BYTES }, (_, index) => {
    const at = index * PLACEMENT_BYTES;
    return { x: view.readUInt16BE(at), y: view.readUInt16BE(at + 2), plane: view[at + 4]!, type: view[at + 5]! >> 2, orientation: view[at + 5]! & 3 };
  });
}

/**
 * Reads the regions twice, first to count each object's placements, so the index can be written into buffers of the
 * right size; keeping five million placements as JavaScript values would not fit in the loader's memory.
 */
export async function buildMaps(regionIds: readonly number[], filesOf: (id: number) => Promise<RegionFiles | undefined>): Promise<MapData> {
  const mapRegions: MapRegionRecord[] = [];
  const counts = new Map<number, number>();
  let unreadable = 0;
  for (const id of regionIds) {
    const files = await filesOf(id);
    let locations: Location[];
    try {
      if (!files) throw new RangeError("not a region");
      locations = parseLocations(files.locations, id);
      parseTerrain(files.terrain, id);
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      unreadable++;
      continue;
    }
    for (const location of locations) counts.set(location.id, (counts.get(location.id) ?? 0) + 1);
    mapRegions.push({ id, locationCount: locations.length, terrain: deflate(files.terrain), locations: deflate(files.locations) });
  }
  if (unreadable > Math.max(1, regionIds.length * MAX_UNREADABLE_SHARE)) {
    throw new Error(`${unreadable} of ${regionIds.length} map regions could not be read`);
  }

  const index = new Map([...counts].map(([objectId, count]) => [objectId, { data: Buffer.alloc(count * PLACEMENT_BYTES), at: 0 }]));
  for (const region of mapRegions) {
    for (const { id, x, y, plane, type, orientation } of readLocations(region.locations, region.id)) {
      const entry = index.get(id)!;
      entry.data.writeUInt16BE(x, entry.at);
      entry.data.writeUInt16BE(y, entry.at + 2);
      entry.data[entry.at + 4] = plane;
      entry.data[entry.at + 5] = (type << 2) | orientation;
      entry.at += PLACEMENT_BYTES;
    }
  }
  return { mapRegions, objectLocations: [...index].map(([objectId, { data }]) => ({ objectId, data })) };
}
