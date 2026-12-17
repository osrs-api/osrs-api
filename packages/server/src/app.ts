import { Hono } from "hono";
import type { DatabaseSync } from "node:sqlite";
import { getEntity, getMeta, getRelations, listEntities, type ListOptions } from "./db.js";
import { BASE_KIND, KINDS, type EntityKind, type EntityType } from "./model.js";

const COLLECTIONS: Record<string, EntityType> = { items: "item", npcs: "npc", objects: "object" };
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 500;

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

function parseListOptions(type: EntityType, query: Query): ListOptions | string {
  const limit = parseInteger(query.limit, DEFAULT_LIMIT, 1, MAX_LIMIT);
  if (limit === undefined) return `limit must be an integer from 1 to ${MAX_LIMIT}`;
  const offset = parseInteger(query.offset, 0, 0, Number.MAX_SAFE_INTEGER);
  if (offset === undefined) return "offset must be a non-negative integer";
  const kinds = parseKinds(type, query.kind);
  if (kinds === undefined) return `kind must be "all" or a comma-separated list of: ${KINDS[type].join(", ")}`;
  return { name: query.name, contains: query.q, kinds, limit, offset };
}

/** `getDb` is called per request so a freshly loaded database can replace the old one without a restart. */
export function createApp(getDb: () => DatabaseSync | undefined = () => undefined): Hono {
  const app = new Hono();

  app.get("/health", (c) => c.json({ status: "ok" }));

  app.use("*", async (c, next) => {
    if (!getDb()) return c.json({ error: "Game data has not been loaded yet" }, 503);
    await next();
  });

  app.get("/revision", (c) => c.json(getMeta(getDb()!)));

  for (const [collection, type] of Object.entries(COLLECTIONS)) {
    app.get(`/${collection}`, (c) => {
      const options = parseListOptions(type, c.req.query());
      if (typeof options === "string") return c.json({ error: options }, 400);
      const { rows, total } = listEntities(getDb()!, type, options);
      return c.json({ data: rows, total, limit: options.limit, offset: options.offset });
    });

    app.get(`/${collection}/:id`, (c) => {
      const id = Number(c.req.param("id"));
      if (!Number.isInteger(id) || id < 0) return c.json({ error: "id must be a non-negative integer" }, 400);
      const entity = getEntity(getDb()!, type, id);
      if (!entity) return c.json({ error: `No ${type} with id ${id}` }, 404);
      return c.json({ ...entity, relations: getRelations(getDb()!, type, id) });
    });
  }

  return app;
}
