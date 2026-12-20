import { COLLECTIONS, DEFAULT_LIMIT, KINDS, MAX_LIMIT, RELATION_TYPES, type EntityType } from "./model.js";

export interface OpenApiOptions {
  apiKeyRequired: boolean;
  rateLimited: boolean;
}

type Schema = Record<string, unknown>;

const integer: Schema = { type: "integer" };
const nullableString: Schema = { type: ["string", "null"] };
const optionList: Schema = { type: "array", items: nullableString, description: "Five option slots; null where unused." };
const params: Schema = {
  type: "object",
  additionalProperties: { type: ["string", "number"] },
  description: "Raw cache params keyed by param id. 64-bit values are strings.",
};

const internalName: Schema = { ...nullableString, description: "The game developers' own identifier, such as `fake_mindrune`; null where the cache has none." };

const FIELDS: Record<EntityType, Record<string, Schema>> = {
  item: {
    internalName,
    examine: nullableString,
    members: { type: "boolean" },
    tradeable: { type: "boolean" },
    grandExchangeable: { type: "boolean" },
    stackable: { type: "boolean" },
    cost: integer,
    weight: { ...integer, description: "Grams." },
    inventoryOptions: optionList,
    category: integer,
    params,
  },
  npc: {
    internalName,
    size: integer,
    combatLevel: integer,
    hitpoints: integer,
    attack: integer,
    strength: integer,
    defence: integer,
    ranged: integer,
    magic: integer,
    options: optionList,
    category: integer,
    minimapVisible: { type: "boolean" },
    params,
  },
  object: {
    internalName,
    width: integer,
    length: integer,
    options: optionList,
    blocksProjectile: { type: "boolean" },
    category: integer,
    params,
  },
};

const value: Schema = { type: ["string", "number"], description: "A number or a string; 64-bit values are strings." };
const typeSchema = (description: string): Schema => ({ type: "string", description });
const TYPE_NOTE =
  "A script type such as `int`, `string`, `item`, `npc`, `obj`, `enum`, `struct`, `sprite` or `stat`. Values of a type that names another kind of thing (`item`, `npc`, `obj`, `enum`, `struct`, `sprite`) are that thing's id; a few types the decoder has no name for appear as `unknown_<code>`.";

interface TableCollection {
  path: string;
  tag: string;
  schema: string;
  noun: string;
  summary: Schema;
  /** Summary fields a list only returns when asked for. */
  optional?: Schema;
  detail?: Schema;
  filters: Schema[];
  detailDescription: string;
}

const pagingParameters: Schema[] = [
  { name: "limit", in: "query", schema: { ...integer, minimum: 1, maximum: MAX_LIMIT, default: DEFAULT_LIMIT } },
  { name: "offset", in: "query", schema: { ...integer, minimum: 0, default: 0 } },
];

const dbColumns: Schema = {
  type: "array",
  description: "Columns that are set, ordered by `index`.",
  items: {
    type: "object",
    required: ["index", "name", "types", "values"],
    properties: {
      index: integer,
      name: { type: ["string", "null"] },
      types: { type: "array", items: typeSchema(TYPE_NOTE) },
      values: { type: "array", description: "Tuples shaped like `types`.", items: { type: "array", items: value } },
    },
  },
};

const text: Schema = { type: "string" };
const nullableText: Schema = { type: ["string", "null"] };
const nullableNumber: Schema = { type: ["integer", "null"] };
const object = (properties: Schema): Schema => ({ type: "object", required: Object.keys(properties), properties });
const array = (items: Schema): Schema => ({ type: "array", items });
const namedRef = object({ id: integer, name: nullableText });
const statLevels = array(object({ stat: namedRef, level: integer }));
const nameFilters: Schema[] = [
  { name: "name", in: "query", description: "Exact name, case-insensitive.", schema: text },
  { name: "q", in: "query", description: "Substring of the name, case-insensitive.", schema: text },
];
const oneOf = (name: string, values: string[]): Schema => ({ name, in: "query", schema: { type: "string", enum: values } });

const GUIDES: TableCollection[] = [
  {
    path: "quests",
    tag: "Quests",
    schema: "Quest",
    noun: "quest",
    detailDescription: "A quest or miniquest: its requirements, rewards in experience and where it starts.",
    filters: [...nameFilters, oneOf("type", ["quest", "miniquest"])],
    summary: {
      id: integer,
      name: text,
      type: text,
      members: { type: "boolean" },
      difficulty: nullableText,
      length: nullableText,
      startLocation: nullableText,
      series: nullableText,
      questPoints: nullableNumber,
      releaseDate: { ...nullableText, description: "`YYYY-MM-DD`." },
      startNpcId: nullableNumber,
      requiredStats: statLevels,
      recommendedStats: statLevels,
      requiredQuests: array(namedRef),
      requiredQuestPoints: nullableNumber,
      requiredCombatLevel: nullableNumber,
      xpRewards: array(object({ stat: namedRef, xp: { type: "number" } })),
    },
  },
  {
    path: "spells",
    tag: "Spells",
    schema: "Spell",
    noun: "spell",
    detailDescription: "A spell, with the runes and any staff one cast needs in `items`. The id is that of the hidden item that holds the spell.",
    filters: [...nameFilters, oneOf("spellbook", ["standard", "ancient", "lunar", "arceuus"])],
    summary: { id: integer, name: text, spellbook: text, level: nullableNumber, description: nullableText, spriteId: nullableNumber, items: array(object({ id: integer, name: nullableText, quantity: integer })) },
  },
  {
    path: "prayers",
    tag: "Prayers",
    schema: "Prayer",
    noun: "prayer",
    detailDescription: "A prayer. `book` is null for prayers in neither prayer book, such as ones that replace a standard prayer once unlocked.",
    filters: [...nameFilters, oneOf("book", ["standard", "ruinous"])],
    summary: { id: integer, name: text, book: nullableText, level: nullableNumber, description: nullableText, spriteId: nullableNumber },
  },
  {
    path: "skills",
    tag: "Skills",
    schema: "Skill",
    noun: "skill",
    detailDescription: "A skill and everything its skill guide says each level unlocks. The id is the stat id.",
    filters: nameFilters,
    summary: { id: integer, name: text, spriteId: nullableNumber },
    detail: { unlocks: array(object({ level: { ...nullableNumber, description: "Null for general information about the skill." }, text: nullableText, section: nullableText, members: { type: "boolean" }, icon: { anyOf: [namedRef, { type: "null" }] } })) },
  },
  {
    path: "slayer/masters",
    tag: "Slayer masters",
    schema: "SlayerMaster",
    noun: "slayer master",
    detailDescription: "A slayer master and the tasks they can assign. A task's chance is its `weight` out of the weights of the tasks you qualify for.",
    filters: nameFilters,
    summary: { id: integer, name: text },
    detail: { assignments: array(object({ task: namedRef, weight: nullableNumber, minAmount: nullableNumber, maxAmount: nullableNumber })) },
  },
  {
    path: "slayer/tasks",
    tag: "Slayer tasks",
    schema: "SlayerTask",
    noun: "slayer task",
    detailDescription: "Something that can be assigned, and what you need for it.",
    filters: nameFilters,
    summary: { id: integer, name: text, minCombatLevel: nullableNumber, requiredStats: statLevels },
  },
  {
    path: "slayer/unlocks",
    tag: "Slayer unlocks",
    schema: "SlayerUnlock",
    noun: "slayer unlock",
    detailDescription: "A reward bought with slayer points.",
    filters: nameFilters,
    summary: { id: integer, name: text, description: nullableText, cost: nullableNumber, icon: { anyOf: [namedRef, { type: "null" }] } },
  },
];

const TABLES: TableCollection[] = [
  ...GUIDES,
  {
    path: "dbtables",
    tag: "DB tables",
    schema: "DbTable",
    noun: "database table",
    detailDescription: "A table of the game's internal database, such as `quest` or `slayer_task`. Column `values` are the defaults for rows that leave the column unset.",
    filters: [
      { name: "name", in: "query", description: "Exact name, case-insensitive.", schema: { type: "string" } },
      { name: "q", in: "query", description: "Substring of the name, case-insensitive.", schema: { type: "string" } },
    ],
    summary: { id: integer, name: nullableString, rowCount: integer },
    detail: { columns: dbColumns },
  },
  {
    path: "dbrows",
    tag: "DB rows",
    schema: "DbRow",
    noun: "database row",
    detailDescription: "One row of a database table. A value of type `dbRow` is the id of another row.",
    filters: [
      { name: "table", in: "query", description: "Only rows of this dbtable id.", schema: { ...integer, minimum: 0 } },
      { name: "name", in: "query", description: "Exact name, case-insensitive.", schema: { type: "string" } },
      { name: "q", in: "query", description: "Substring of the name, case-insensitive.", schema: { type: "string" } },
    ],
    summary: { id: integer, tableId: integer, name: nullableString, columns: dbColumns },
  },
  {
    path: "enums",
    tag: "Enums",
    schema: "Enum",
    noun: "enum",
    detailDescription: "Maps keys to values. Lists of things in the game, such as every skill or every slayer master, are enums.",
    filters: [
      { name: "keyType", in: "query", description: "Only enums with this key type.", schema: { type: "string" } },
      { name: "valueType", in: "query", description: "Only enums with this value type.", schema: { type: "string" } },
      { name: "include", in: "query", description: "`values` adds each enum's values to the list.", schema: { type: "string", enum: ["values"] } },
    ],
    summary: {
      id: integer,
      keyType: typeSchema(TYPE_NOTE),
      valueType: typeSchema("Same names as `keyType`."),
      size: { ...integer, description: "Number of entries." },
    },
    optional: {
      values: { type: "array", description: "The entries' values, ordered by key. Only with `include=values`.", items: value },
    },
    detail: {
      defaultValue: { ...value, description: "What a lookup of a missing key gives." },
      entries: {
        type: "array",
        description: "Ordered by key.",
        items: { type: "object", required: ["key", "value"], properties: { key: integer, value } },
      },
    },
  },
  {
    path: "structs",
    tag: "Structs",
    schema: "Struct",
    noun: "struct",
    detailDescription: "A bag of param values, used by interfaces, quests, music tracks and more. `type` comes from the param's definition.",
    filters: [{ name: "param", in: "query", description: "Only structs that set this param id.", schema: { ...integer, minimum: 0 } }],
    summary: { id: integer, paramCount: integer },
    detail: {
      params: {
        type: "array",
        items: { type: "object", required: ["id", "type", "value"], properties: { id: integer, type: typeSchema(TYPE_NOTE), value } },
      },
    },
  },
  {
    path: "params",
    tag: "Params",
    schema: "Param",
    noun: "param",
    detailDescription: "The definition of a param: its type and default. Items, NPCs, objects and structs carry values for params by id.",
    filters: [{ name: "type", in: "query", description: "Only params of this type.", schema: { type: "string" } }],
    summary: {
      id: integer,
      type: typeSchema(TYPE_NOTE),
      members: { type: "boolean", description: "Whether the param applies to members content." },
      defaultValue: { type: ["string", "number", "null"], description: "Used where an entity sets no value." },
    },
  },
  {
    path: "sprites",
    tag: "Sprites",
    schema: "Sprite",
    noun: "sprite",
    detailDescription: "The size and frame count of a sprite. Fetch the image with `/sprites/{id}/{frame}.png`.",
    filters: [
      { name: "name", in: "query", description: "Exact name, case-insensitive.", schema: { type: "string" } },
      { name: "q", in: "query", description: "Substring of the name, case-insensitive.", schema: { type: "string" } },
    ],
    summary: {
      id: integer,
      name: { ...nullableString, description: "The cache's name for it, such as `stats_icon,0`; the number is the sprite's position in a numbered series." },
      width: { ...integer, description: "Pixels. Every frame of a sprite has this size." },
      height: { ...integer, description: "Pixels." },
      frames: { ...integer, description: "Number of frames, numbered from 0." },
    },
  },
];

const SCHEMA_NAME: Record<EntityType, string> = { item: "Item", npc: "Npc", object: "Object" };
const TAG: Record<EntityType, string> = { item: "Items", npc: "NPCs", object: "Objects" };

const ref = (name: string): Schema => ({ $ref: `#/components/schemas/${name}` });
const jsonResponse = (description: string, schema: Schema): Schema => ({
  description,
  content: { "application/json": { schema } },
});
const errorResponse = (description: string): Schema => jsonResponse(description, ref("Error"));
const notModified: Schema = { description: "Unchanged since the request's `If-None-Match` ETag; no body" };

function entitySchema(type: EntityType): Schema {
  const properties = {
    id: integer,
    name: { ...nullableString, description: "Null when the cache gives the entity no name." },
    kind: { type: "string", enum: KINDS[type] },
    ...FIELDS[type],
  };
  return { type: "object", required: Object.keys(properties), properties };
}

const listName = (type: EntityType) => `${SCHEMA_NAME[type]}List`;
const detailName = (type: EntityType) => `${SCHEMA_NAME[type]}Detail`;

function detailSchema(type: EntityType): Schema {
  return {
    allOf: [ref(SCHEMA_NAME[type])],
    type: "object",
    required: ["relations"],
    properties: { relations: { type: "array", items: ref("Relation") } },
  };
}

function listSchema(type: EntityType): Schema {
  return {
    type: "object",
    required: ["data", "total", "limit", "offset"],
    properties: {
      data: { type: "array", items: ref(SCHEMA_NAME[type]) },
      total: { ...integer, description: "Matches across all pages." },
      limit: integer,
      offset: integer,
    },
  };
}

function listParameters(type: EntityType): Schema[] {
  return [
    { name: "name", in: "query", description: "Exact name, case-insensitive.", schema: { type: "string" } },
    { name: "q", in: "query", description: "Substring of the name, case-insensitive.", schema: { type: "string" } },
    {
      name: "kind",
      in: "query",
      description: `Kinds to include: \`all\` or a comma-separated list of ${KINDS[type].join(", ")}. Defaults to the base kind only; see docs/variants.md.`,
      schema: { type: "string" },
    },
    { name: "limit", in: "query", schema: { ...integer, minimum: 1, maximum: MAX_LIMIT, default: DEFAULT_LIMIT } },
    { name: "offset", in: "query", schema: { ...integer, minimum: 0, default: 0 } },
  ];
}

const required = (properties: Schema): Schema => ({ type: "object", required: Object.keys(properties), properties });

function tableSchemas(table: TableCollection): Record<string, Schema> {
  // Without extra detail fields the summary is the whole thing, so it keeps the plain name.
  const summaryName = table.detail ? `${table.schema}Summary` : table.schema;
  return {
    [summaryName]: { type: "object", required: Object.keys(table.summary), properties: { ...table.summary, ...table.optional } },
    ...(table.detail ? { [table.schema]: required({ ...table.summary, ...table.detail }) } : {}),
    [`${table.schema}List`]: {
      type: "object",
      required: ["data", "total", "limit", "offset"],
      properties: {
        data: { type: "array", items: ref(summaryName) },
        total: { ...integer, description: "Matches across all pages." },
        limit: integer,
        offset: integer,
      },
    },
  };
}

const regionProperties: Schema = {
  id: integer,
  x: { type: "integer", description: "The region's column; `baseX / 64`." },
  y: { type: "integer", description: "The region's row; `baseY / 64`." },
  baseX: { type: "integer", description: "World x of the region's western edge." },
  baseY: { type: "integer", description: "World y of the region's southern edge." },
};
const placement: Schema = {
  x: { type: "integer", description: "World x of the object's south-west tile." },
  y: { type: "integer", description: "World y of the object's south-west tile." },
  plane: { type: "integer", description: "Floor as stored; on bridges the game shows a floor lower than this." },
  type: { type: "integer", description: "Shape slot, 0 to 22: walls are 0 to 3 and 9, wall decorations 4 to 8, ordinary objects 10 and 11, roofs 12 to 21, ground decorations 22." },
  orientation: { type: "integer", description: "Quarter turns clockwise, 0 to 3." },
};
const tileNumbers = (description: string, items: Schema = integer): Schema => ({ type: "array", items, description });
const paged = (items: Schema): Schema => object({ data: array(items), total: integer, limit: integer, offset: integer });
const MAP_SCHEMAS: Record<string, Schema> = {
  MapRegion: object({ ...regionProperties, locationCount: { type: "integer", description: "How many objects are placed in the region." } }),
  MapRegionList: paged(ref("MapRegion")),
  MapTerrain: object({
    ...regionProperties,
    planes: array(object({
      plane: integer,
      heights: tileNumbers("Height of the tile's south-west corner; more negative is higher."),
      underlays: tileNumbers("Cache id of the floor underlay, or null.", nullableNumber),
      overlays: tileNumbers("Cache id of the floor overlay, or null.", nullableNumber),
      shapes: tileNumbers("How the overlay covers the tile, 0 to 11."),
      rotations: tileNumbers("Quarter turns of the overlay shape, 0 to 3."),
      settings: tileNumbers("Bit flags: 1 blocked, 2 bridge, 4 under a roof, 8 drawn a floor lower, 16 hidden from the minimap."),
    })),
  }),
  MapLocations: object({ ...regionProperties, locations: array(object({ id: { type: "integer", description: "The object's id; see /objects/{id}." }, ...placement })) }),
  ObjectLocationList: paged(object(placement)),
};

export function buildOpenApi({ apiKeyRequired, rateLimited }: OpenApiOptions): Schema {
  const extraErrors: Record<string, Schema> = {
    ...(apiKeyRequired ? { "401": errorResponse("Missing or invalid API key") } : {}),
    ...(rateLimited ? { "429": errorResponse("Rate limit exceeded; see the Retry-After header") } : {}),
  };
  const unavailable = errorResponse("Game data has not finished loading yet");

  const paths: Record<string, Schema> = {
    "/health": {
      get: {
        tags: ["Meta"],
        summary: "Liveness check",
        security: [],
        responses: { "200": jsonResponse("Server is up", { type: "object", properties: { status: { const: "ok" } } }) },
      },
    },
    "/revision": {
      get: {
        tags: ["Meta"],
        summary: "Which game cache the data was built from, and how the last update check went",
        description: "Always has `cacheId`, `build`, `loadedAt` and `schema`. When automatic updates are on it also has `lastCheckedAt` and `lastCheckResult` (`updated`, `up-to-date`, `no-complete-cache` or `failed`), plus `lastError` after a failure. Alert on `failed`, or on an old `lastCheckedAt`. Before the first load only the update fields are present.",
        responses: {
          "200": jsonResponse("Build metadata and update status", ref("Revision")),
          ...extraErrors,
        },
      },
    },
  };

  for (const [collection, type] of Object.entries(COLLECTIONS)) {
    const name = SCHEMA_NAME[type];
    paths[`/${collection}`] = {
      get: {
        tags: [TAG[type]],
        summary: `List or search ${collection}`,
        parameters: listParameters(type),
        responses: {
          "200": jsonResponse("A page of results, ordered by id", ref(listName(type))),
          "304": notModified,
          "400": errorResponse("Invalid query parameter"),
          "503": unavailable,
          ...extraErrors,
        },
      },
    };
    paths[`/${collection}/{id}`] = {
      get: {
        tags: [TAG[type]],
        summary: `Get one ${name.toLowerCase()} by id, with its related variants`,
        parameters: [{ name: "id", in: "path", required: true, schema: { ...integer, minimum: 0 } }],
        responses: {
          "200": jsonResponse(`The ${name.toLowerCase()} and its relations`, ref(detailName(type))),
          "304": notModified,
          "400": errorResponse("Invalid id"),
          "404": errorResponse("No such id"),
          "503": unavailable,
          ...extraErrors,
        },
      },
    };
  }

  for (const table of TABLES) {
    paths[`/${table.path}`] = {
      get: {
        tags: [table.tag],
        summary: `List ${table.path}`,
        parameters: [...table.filters, ...pagingParameters],
        responses: {
          "200": jsonResponse("A page of results, ordered by id", ref(`${table.schema}List`)),
          "304": notModified,
          "400": errorResponse("Invalid query parameter"),
          "503": unavailable,
          ...extraErrors,
        },
      },
    };
    paths[`/${table.path}/{id}`] = {
      get: {
        tags: [table.tag],
        summary: `Get one ${table.noun} by id`,
        description: table.detailDescription,
        parameters: [{ name: "id", in: "path", required: true, schema: { ...integer, minimum: 0 } }],
        responses: {
          "200": jsonResponse(`The ${table.noun}`, ref(table.schema)),
          "304": notModified,
          "400": errorResponse("Invalid id"),
          "404": errorResponse("No such id"),
          "503": unavailable,
          ...extraErrors,
        },
      },
    };
  }

  const renderedImages = [
    { path: "/items/{id}/icon.png", tag: "Items", summary: "Get an item's inventory icon as a PNG", size: "36x32 pixels.", missing: "No icon for this item" },
    { path: "/npcs/{id}/image.png", tag: "NPCs", summary: "Get a picture of an NPC as a PNG", size: "The whole body seen from the front, cropped to the model, at most 384 pixels a side.", missing: "No image for this NPC" },
    { path: "/npcs/{id}/chathead.png", tag: "NPCs", summary: "Get an NPC's dialogue chathead as a PNG", size: "Cropped to the model, at most 384 pixels a side. Only NPCs that can talk have one.", missing: "No chathead for this NPC" },
  ];
  for (const { path, tag, summary, size, missing } of renderedImages) {
    paths[path] = {
      get: {
        tags: [tag],
        summary,
        description: `${size} These images are made by the optional icon renderer, so this is a 404 on a server where it has not been run, and for things added since it last ran. A page can use this URL as an \`<img>\` source only when no API key is set.`,
        parameters: [{ name: "id", in: "path", required: true, schema: { ...integer, minimum: 0 } }],
        responses: {
          "200": { description: "A PNG image", content: { "image/png": { schema: { type: "string", format: "binary" } } } },
          "304": notModified,
          "400": errorResponse("Invalid id"),
          "404": errorResponse(missing),
          "503": unavailable,
          ...extraErrors,
        },
      },
    };
  }

  paths["/sprites/{id}/{frame}.png"] = {
    get: {
      tags: ["Sprites"],
      summary: "Get one frame of a sprite as a PNG",
      description: "The full canvas, with transparent padding. Black pixels in the game's sprites are transparent. The image carries the same `ETag` and cache headers as the data routes, so a page can use this URL as an `<img>` source only when no API key is set.",
      parameters: [
        { name: "id", in: "path", required: true, schema: { ...integer, minimum: 0 } },
        { name: "frame", in: "path", required: true, schema: { ...integer, minimum: 0 } },
      ],
      responses: {
        "200": { description: "A PNG image", content: { "image/png": { schema: { type: "string", format: "binary" } } } },
        "304": notModified,
        "400": errorResponse("Invalid id"),
        "404": errorResponse("No such sprite or frame"),
        "503": unavailable,
        ...extraErrors,
      },
    },
  };

  const mapRoute = (path: string, summary: string, schema: string, extra: { description?: string; parameters?: Schema[]; notFound?: string } = {}) => {
    const byId = path.includes("{id}");
    paths[path] = {
      get: {
        tags: ["Map"],
        summary,
        ...(extra.description ? { description: extra.description } : {}),
        parameters: [...(byId ? [{ name: "id", in: "path", required: true, schema: { ...integer, minimum: 0 } }] : []), ...(extra.parameters ?? [])],
        responses: {
          "200": jsonResponse(summary, ref(schema)),
          "304": notModified,
          "400": errorResponse(byId ? "Invalid id or query parameter" : "Invalid query parameter"),
          ...(byId ? { "404": errorResponse(extra.notFound ?? "No such map region") } : {}),
          "503": unavailable,
          ...extraErrors,
        },
      },
    };
  };
  const plane: Schema = { name: "plane", in: "query", schema: { type: "integer", minimum: 0, maximum: 3 }, description: "Only this floor; 0 is the ground." };
  mapRoute("/map/regions", "List map regions", "MapRegionList", { parameters: pagingParameters, description: "The world is cut into regions of 64x64 tiles. A region's id is `x * 256 + y`, so the tile (3222, 3218) is in region `(3222 >> 6) * 256 + (3218 >> 6)`, 12850." });
  mapRoute("/map/regions/{id}", "Get one map region", "MapRegion");
  mapRoute("/map/regions/{id}/terrain", "Get the ground of a region", "MapTerrain", { parameters: [plane], description: "Each array has 4096 entries, one per tile, indexed `x * 64 + y` from the region's south-west corner." });
  mapRoute("/map/regions/{id}/locations", "Get the objects placed in a region", "MapLocations", { parameters: [plane] });
  mapRoute("/objects/{id}/locations", "List where an object is placed", "ObjectLocationList", { parameters: pagingParameters, notFound: "No such object" });

  return {
    openapi: "3.1.0",
    info: {
      title: "osrs-api",
      version: "0.1.0",
      description:
        "Old School RuneScape static data decoded from the game cache. Noted items, placeholders and transforming NPCs/objects are separate entities linked by `relations`; see docs/variants.md in the repository. Data responses carry an `ETag` and may be cached for 5 minutes.",
      license: { name: "MIT", identifier: "MIT" },
    },
    tags: [{ name: "Items" }, { name: "NPCs" }, { name: "Objects" }, ...TABLES.map(({ tag }) => ({ name: tag })), { name: "Map" }, { name: "Meta" }],
    ...(apiKeyRequired ? { security: [{ apiKey: [] }] } : {}),
    paths,
    components: {
      ...(apiKeyRequired ? { securitySchemes: { apiKey: { type: "http", scheme: "bearer", description: "Send the key as `Authorization: Bearer <key>`." } } } : {}),
      schemas: {
        Error: { type: "object", required: ["error"], properties: { error: { type: "string" } } },
        Condition: {
          type: "object",
          description: "When a relation applies: a stack size, or the value of the varbit/varp that selects the child.",
          properties: { minQuantity: integer, varbit: integer, varp: integer, value: integer, otherwise: { const: true } },
        },
        Relation: {
          type: "object",
          required: ["relation", "id", "name", "kind"],
          properties: {
            relation: { type: "string", enum: RELATION_TYPES },
            id: integer,
            name: nullableString,
            kind: { type: "string" },
            condition: ref("Condition"),
          },
        },
        Revision: { type: "object", additionalProperties: { type: "string" } },
        ...MAP_SCHEMAS,
        ...Object.assign({}, ...TABLES.map(tableSchemas)),
        ...Object.fromEntries(
          (Object.keys(FIELDS) as EntityType[]).flatMap((type) => [
            [SCHEMA_NAME[type], entitySchema(type)],
            [listName(type), listSchema(type)],
            [detailName(type), detailSchema(type)],
          ]),
        ),
      },
    },
  };
}

const SCALAR_VERSION = "1.88.2";
const SCALAR_INTEGRITY = "sha384-vKVX4PnhFVREy/cOisjGw8WYNsEQEIeg9rgRioa/oWYHDcL2dwfuvOcr5KPzWbnN";

/** The UI script comes from a CDN, pinned and integrity-checked; the spec itself is always served locally at /openapi.json. */
export const DOCS_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>osrs-api</title>
</head>
<body>
  <script id="api-reference" data-url="openapi.json"></script>
  <script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference@${SCALAR_VERSION}/dist/browser/standalone.js" integrity="${SCALAR_INTEGRITY}" crossorigin="anonymous"></script>
</body>
</html>
`;
