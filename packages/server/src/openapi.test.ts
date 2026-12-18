import { describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { buildEntities } from "./decode.js";
import { createDatabase, populate } from "./db.js";
import { buildOpenApi } from "./openapi.js";
import { fixtureItems, fixtureNpcs, fixtureObjects } from "./testing/fixtures.js";

const db = createDatabase(":memory:");
const { entities, relations } = buildEntities(fixtureItems, fixtureNpcs, fixtureObjects);
populate(db, entities, relations, {});
const app = createApp(() => db);

type Spec = {
  paths: Record<string, unknown>;
  components: { schemas: Record<string, { required: string[]; properties: Record<string, unknown> }>; securitySchemes?: unknown };
  security?: unknown;
};
const spec = buildOpenApi({ apiKeyRequired: false, rateLimited: false }) as unknown as Spec;

describe("OpenAPI spec", () => {
  it("documents exactly the data routes the app serves", () => {
    const served = app.routes
      .filter((route) => route.method === "GET" && !["/docs", "/openapi.json"].includes(route.path))
      .map((route) => route.path.replace(/:(\w+)\{[^}]*\.png\}/g, "{$1}.png").replace(/:(\w+)/g, "{$1}"))
      .sort();
    expect(Object.keys(spec.paths).sort()).toEqual([...new Set(served)]);
  });

  it.each([
    ["item", "/items/4151", "Item"],
    ["npc", "/npcs/200", "Npc"],
    ["object", "/objects/2", "Object"],
  ])("describes every field a %s response carries, and no others", async (_type, path, schemaName) => {
    const body = (await (await app.request(path)).json()) as Record<string, unknown>;
    const { required, properties } = spec.components.schemas[schemaName]!;
    expect(Object.keys(body).filter((key) => key !== "relations").sort()).toEqual(Object.keys(properties).sort());
    expect(required.sort()).toEqual(Object.keys(properties).sort());
  });

  it("is served as JSON at /openapi.json", async () => {
    const response = await app.request("/openapi.json");
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(((await response.json()) as { openapi: string }).openapi).toBe("3.1.0");
  });

  it("mentions the API key and rate limit only when they are on", () => {
    expect(spec.security).toBeUndefined();
    expect(JSON.stringify(spec)).not.toContain("429");
    const hardened = buildOpenApi({ apiKeyRequired: true, rateLimited: true });
    expect(JSON.stringify(hardened)).toContain("bearer");
    expect(JSON.stringify(hardened)).toContain("429");
  });

  it("serves a docs page that loads the spec and pins its script", async () => {
    const html = await (await app.request("/docs")).text();
    expect(html).toContain('data-url="openapi.json"');
    expect(html).toMatch(/integrity="sha384-/);
  });
});
