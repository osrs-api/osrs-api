import { Hono, type Context, type Handler, type MiddlewareHandler } from "hono";
import { bearerAuth } from "hono/bearer-auth";
import { cors } from "hono/cors";
import { etag, RETAINED_304_HEADERS } from "hono/etag";
import { readFile } from "node:fs/promises";
import type { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { getEntity, getMeta, getRelations, listEntities, type ListOptions } from "./db.js";
import { GUIDE_COLLECTIONS, type GuideCollection } from "./guides.js";
import { buildOpenApi, DOCS_HTML } from "./openapi.js";
import { rateLimit } from "./security.js";
import { getDbRow, getDbTable, getEnum, getGuide, getParam, getSprite, getSpriteFrame, getStruct, listDbRows, listDbTables, listEnums, listGuides, listParams, listSprites, listStructs, type Page, type Paging, getMapFile, getMapRegion, getObjectPlacements, listMapRegions } from "./tables-db.js";
import { PLANES, readLocations, readTerrain, regionPosition, unpackPlacements } from "./maps.js";
import { BASE_KIND, COLLECTIONS, DEFAULT_LIMIT, KINDS, MAX_LIMIT, type EntityKind, type EntityType } from "./model.js";

type Query = Record<string, string | undefined>;

function parseInteger(value: string | undefined, fallback: number, min: number, max: number): number | undefined {
  if (value === undefined) return fallback;
  const number = Number(value);
  return Number.isInteger(number) && number >= min && number <= max ? number : undefined;
}

function parseKinds(type: EntityType, value: string | undefined): EntityKind[] | undefined {
  if (value === undefined) return [BASE_KIND[type]];
  if (value === "all") return [...KINDS[type]];
  const kinds = value.split(",") as EntityKind[];
  return kinds.every((kind) => KINDS[type].includes(kind)) ? kinds : undefined;
}

function parsePaging(query: Query): Paging | string {
  const limit = parseInteger(query.limit, DEFAULT_LIMIT, 1, MAX_LIMIT);
  if (limit === undefined) return `limit must be an integer from 1 to ${MAX_LIMIT}`;
  const offset = parseInteger(query.offset, 0, 0, Number.MAX_SAFE_INTEGER);
  if (offset === undefined) return "offset must be a non-negative integer";
  return { limit, offset };
}

function parseListOptions(type: EntityType, query: Query): ListOptions | string {
  const paging = parsePaging(query);
  if (typeof paging === "string") return paging;
  const kinds = parseKinds(type, query.kind);
  if (kinds === undefined) return `kind must be "all" or a comma-separated list of: ${KINDS[type].join(", ")}`;
  return { name: query.name, contains: query.q, kinds, ...paging };
}

const pageBody = <T>({ rows, total }: Page<T>, { limit, offset }: Paging) => ({ data: rows, total, limit, offset });

export interface AppOptions {
  /** Requests to data routes must send one of these as a bearer token. */
  apiKeys?: string[];
  /** Per client address; 0 turns the limit off. */
  rateLimitPerMinute?: number;
  /** How many reverse proxies sit in front, so X-Forwarded-For can be trusted; 0 uses the socket address. */
  trustProxyHops?: number;
  corsOrigin?: string | string[];
  /** Extra fields for /revision, such as when the last update check ran and whether it failed. */
  getUpdateStatus?: () => Record<string, string>;
  /** Where the icon renderer writes its PNGs; without it every rendered image is a 404. */
  imagesDir?: string;
}

const RENDERED_IMAGES = [
  { path: "/items/:id/icon.png", directory: "items", what: "icon for item" },
  { path: "/npcs/:id/image.png", directory: "npcs", what: "image for NPC" },
  { path: "/npcs/:id/chathead.png", directory: "chatheads", what: "chathead for NPC" },
];

/** The data only changes when a new revision loads, so a few minutes of staleness is harmless and saves repeat requests. */
const CACHE_SECONDS = 300;

/** Hono drops every other header from a 304, but a script reading one needs the CORS and rate limit headers on it too. */
const KEPT_ON_304 = [...RETAINED_304_HEADERS, "Access-Control-Allow-Origin", "Access-Control-Expose-Headers", "RateLimit-Limit", "RateLimit-Remaining", "RateLimit-Reset"];

const RATE_LIMIT_HEADERS = ["RateLimit-Limit", "RateLimit-Remaining", "RateLimit-Reset", "Retry-After"];

/** `getDb` is called per request so a freshly loaded database can replace the old one without a restart. */
export function createApp(getDb: () => DatabaseSync | undefined = () => undefined, options: AppOptions = {}): Hono {
  const { apiKeys = [], rateLimitPerMinute = 0, trustProxyHops = 0, corsOrigin = "*", getUpdateStatus, imagesDir } = options;
  const app = new Hono();

  app.use("*", cors({ origin: corsOrigin, allowMethods: ["GET", "HEAD", "OPTIONS"], allowHeaders: ["Authorization"], exposeHeaders: RATE_LIMIT_HEADERS, maxAge: 86400 }));

  // Registered before the limiter and the key check so container health probes never need either.
  app.get("/health", (c) => c.json({ status: "ok" }));

  if (rateLimitPerMinute > 0) app.use("*", rateLimit({ limitPerMinute: rateLimitPerMinute, trustProxyHops }));

  const openApi = buildOpenApi({ apiKeyRequired: apiKeys.length > 0, rateLimited: rateLimitPerMinute > 0 });
  app.get("/openapi.json", (c) => c.json(openApi));
  app.get("/docs", (c) => c.html(DOCS_HTML));

  if (apiKeys.length > 0) {
    const invalid = { message: { error: "Missing or invalid API key; send Authorization: Bearer <key>" } };
    app.use("*", bearerAuth({ token: apiKeys, noAuthenticationHeader: invalid, invalidAuthenticationHeader: invalid, invalidToken: invalid }));
  }

  // Before the first load there is no database, but a failed first download is exactly what this has to show.
  app.get("/revision", (c) => {
    const db = getDb();
    return c.json({ ...(db ? getMeta(db) : {}), ...getUpdateStatus?.() });
  });

  app.use("*", async (c, next) => {
    if (!getDb()) return c.json({ error: "Game data has not been loaded yet" }, 503);
    await next();
  });

  // `private` when keyed, so a shared cache cannot hand one key holder's response to someone without a key.
  const cacheControl = `${apiKeys.length > 0 ? "private" : "public"}, max-age=${CACHE_SECONDS}`;
  const cacheable: MiddlewareHandler = async (c, next) => {
    await next();
    if (c.res.status === 200) c.header("Cache-Control", cacheControl);
  };

  const cached = (path: string, handler: Handler) => app.get(path, etag({ retainedHeaders: KEPT_ON_304 }), cacheable, handler);
  const idOf = (c: Context) => {
    const id = Number(c.req.param("id"));
    return Number.isInteger(id) && id >= 0 ? id : undefined;
  };
  const badId = (c: Context) => c.json({ error: "id must be a non-negative integer" }, 400);

  for (const [collection, type] of Object.entries(COLLECTIONS)) {
    cached(`/${collection}`, (c) => {
      const options = parseListOptions(type, c.req.query());
      if (typeof options === "string") return c.json({ error: options }, 400);
      const { rows, total } = listEntities(getDb()!, type, options);
      return c.json({ data: rows, total, limit: options.limit, offset: options.offset });
    });

    cached(`/${collection}/:id`, (c) => {
      const id = idOf(c);
      if (id === undefined) return badId(c);
      const entity = getEntity(getDb()!, type, id);
      if (!entity) return c.json({ error: `No ${type} with id ${id}` }, 404);
      return c.json({ ...entity, relations: getRelations(getDb()!, type, id) });
    });
  }

  for (const { path, directory, what } of RENDERED_IMAGES) {
    cached(path, async (c) => {
      const id = idOf(c);
      if (id === undefined) return badId(c);
      const png = imagesDir === undefined ? undefined : await readFile(join(imagesDir, directory, `${id}.png`)).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== "ENOENT") throw error;
        return undefined;
      });
      return png ? c.body(png, 200, { "Content-Type": "image/png" }) : c.json({ error: `No ${what} ${id}` }, 404);
    });
  }

  const groupFilter: Partial<Record<GuideCollection, string>> = { quests: "type", spells: "spellbook", prayers: "book" };
  for (const collection of GUIDE_COLLECTIONS) {
    cached(`/${collection}`, (c) => {
      const query = c.req.query();
      const paging = parsePaging(query);
      if (typeof paging === "string") return c.json({ error: paging }, 400);
      const group = groupFilter[collection];
      return c.json(pageBody(listGuides(getDb()!, collection, { name: query.name, contains: query.q, group: group && query[group], ...paging }), paging));
    });
    cached(`/${collection}/:id`, (c) => {
      const id = idOf(c);
      if (id === undefined) return badId(c);
      const found = getGuide(getDb()!, collection, id);
      return found ? c.json(found) : c.json({ error: `Nothing with id ${id} in ${collection}` }, 404);
    });
  }

  cached("/map/regions", (c) => {
    const paging = parsePaging(c.req.query());
    if (typeof paging === "string") return c.json({ error: paging }, 400);
    return c.json(pageBody(listMapRegions(getDb()!, paging), paging));
  });
  const noRegion = (c: Context, id: number) => c.json({ error: `No map region with id ${id}` }, 404);
  cached("/map/regions/:id", (c) => {
    const id = idOf(c);
    if (id === undefined) return badId(c);
    const region = getMapRegion(getDb()!, id);
    return region ? c.json(region) : noRegion(c, id);
  });
  const planeOf = (c: Context) => {
    const plane = c.req.query("plane");
    return plane === undefined ? null : parseInteger(plane, 0, 0, PLANES - 1);
  };
  const badPlane = (c: Context) => c.json({ error: `plane must be a whole number from 0 to ${PLANES - 1}` }, 400);
  cached("/map/regions/:id/terrain", (c) => {
    const id = idOf(c);
    if (id === undefined) return badId(c);
    const plane = planeOf(c);
    if (plane === undefined) return badPlane(c);
    const data = getMapFile(getDb()!, id, "terrain");
    if (!data) return noRegion(c, id);
    const planes = readTerrain(data, id);
    return c.json({ id, ...regionPosition(id), planes: plane === null ? planes : [planes[plane]] });
  });
  cached("/map/regions/:id/locations", (c) => {
    const id = idOf(c);
    if (id === undefined) return badId(c);
    const plane = planeOf(c);
    if (plane === undefined) return badPlane(c);
    const data = getMapFile(getDb()!, id, "locations");
    if (!data) return noRegion(c, id);
    const locations = readLocations(data, id);
    return c.json({ id, ...regionPosition(id), locations: plane === null ? locations : locations.filter((location) => location.plane === plane) });
  });
  cached("/objects/:id/locations", (c) => {
    const id = idOf(c);
    if (id === undefined) return badId(c);
    const paging = parsePaging(c.req.query());
    if (typeof paging === "string") return c.json({ error: paging }, 400);
    if (!getEntity(getDb()!, "object", id)) return c.json({ error: `No object with id ${id}` }, 404);
    const { total, data } = getObjectPlacements(getDb()!, id, paging);
    return c.json(pageBody({ rows: unpackPlacements(data), total }, paging));
  });

  cached("/enums", (c) => {
    const paging = parsePaging(c.req.query());
    if (typeof paging === "string") return c.json({ error: paging }, 400);
    const { keyType, valueType, include } = c.req.query();
    if (include !== undefined && include !== "values") return c.json({ error: "include must be values" }, 400);
    return c.json(pageBody(listEnums(getDb()!, { keyType, valueType, values: include === "values", ...paging }), paging));
  });
  cached("/enums/:id", (c) => {
    const id = idOf(c);
    if (id === undefined) return badId(c);
    const found = getEnum(getDb()!, id);
    return found ? c.json(found) : c.json({ error: `No enum with id ${id}` }, 404);
  });

  cached("/structs", (c) => {
    const query = c.req.query();
    const paging = parsePaging(query);
    if (typeof paging === "string") return c.json({ error: paging }, 400);
    const param = parseInteger(query.param, -1, 0, Number.MAX_SAFE_INTEGER);
    if (param === undefined) return c.json({ error: "param must be a non-negative integer" }, 400);
    return c.json(pageBody(listStructs(getDb()!, { ...(query.param !== undefined ? { param } : {}), ...paging }), paging));
  });
  cached("/structs/:id", (c) => {
    const id = idOf(c);
    if (id === undefined) return badId(c);
    const found = getStruct(getDb()!, id);
    return found ? c.json(found) : c.json({ error: `No struct with id ${id}` }, 404);
  });

  cached("/params", (c) => {
    const paging = parsePaging(c.req.query());
    if (typeof paging === "string") return c.json({ error: paging }, 400);
    return c.json(pageBody(listParams(getDb()!, { type: c.req.query("type"), ...paging }), paging));
  });
  cached("/params/:id", (c) => {
    const id = idOf(c);
    if (id === undefined) return badId(c);
    const found = getParam(getDb()!, id);
    return found ? c.json(found) : c.json({ error: `No param with id ${id}` }, 404);
  });

  cached("/dbtables", (c) => {
    const query = c.req.query();
    const paging = parsePaging(query);
    if (typeof paging === "string") return c.json({ error: paging }, 400);
    return c.json(pageBody(listDbTables(getDb()!, { name: query.name, contains: query.q, ...paging }), paging));
  });
  cached("/dbtables/:id", (c) => {
    const id = idOf(c);
    if (id === undefined) return badId(c);
    const found = getDbTable(getDb()!, id);
    return found ? c.json(found) : c.json({ error: `No dbtable with id ${id}` }, 404);
  });

  cached("/dbrows", (c) => {
    const query = c.req.query();
    const paging = parsePaging(query);
    if (typeof paging === "string") return c.json({ error: paging }, 400);
    const table = parseInteger(query.table, -1, 0, Number.MAX_SAFE_INTEGER);
    if (table === undefined) return c.json({ error: "table must be a non-negative integer" }, 400);
    return c.json(pageBody(listDbRows(getDb()!, { ...(query.table !== undefined ? { table } : {}), name: query.name, contains: query.q, ...paging }), paging));
  });
  cached("/dbrows/:id", (c) => {
    const id = idOf(c);
    if (id === undefined) return badId(c);
    const found = getDbRow(getDb()!, id);
    return found ? c.json(found) : c.json({ error: `No dbrow with id ${id}` }, 404);
  });

  cached("/sprites", (c) => {
    const query = c.req.query();
    const paging = parsePaging(query);
    if (typeof paging === "string") return c.json({ error: paging }, 400);
    return c.json(pageBody(listSprites(getDb()!, { name: query.name, contains: query.q, ...paging }), paging));
  });
  cached("/sprites/:id", (c) => {
    const id = idOf(c);
    if (id === undefined) return badId(c);
    const found = getSprite(getDb()!, id);
    return found ? c.json(found) : c.json({ error: `No sprite with id ${id}` }, 404);
  });
  cached("/sprites/:id/:frame{[0-9]+\\.png}", (c) => {
    const id = idOf(c);
    if (id === undefined) return badId(c);
    const frame = parseInt(c.req.param("frame")!, 10);
    const png = getSpriteFrame(getDb()!, id, frame);
    return png ? c.body(png, 200, { "Content-Type": "image/png" }) : c.json({ error: `No frame ${frame} of sprite ${id}` }, 404);
  });

  return app;
}
