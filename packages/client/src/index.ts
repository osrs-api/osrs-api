import createClient from "openapi-fetch";
import type { components, paths } from "./schema.js";

export type NpcImageKind = "image" | "chathead";

export type Schemas = components["schemas"];
export type Item = Schemas["Item"];
export type ItemDetail = Schemas["ItemDetail"];
export type ItemList = Schemas["ItemList"];
export type Npc = Schemas["Npc"];
export type NpcDetail = Schemas["NpcDetail"];
export type NpcList = Schemas["NpcList"];
export type GameObject = Schemas["Object"];
export type ObjectDetail = Schemas["ObjectDetail"];
export type ObjectList = Schemas["ObjectList"];
export type Relation = Schemas["Relation"];
export type Condition = Schemas["Condition"];
export type EnumSummary = Schemas["EnumSummary"];
export type EnumDetail = Schemas["Enum"];
export type EnumList = Schemas["EnumList"];
export type StructSummary = Schemas["StructSummary"];
export type StructDetail = Schemas["Struct"];
export type StructList = Schemas["StructList"];
export type Param = Schemas["Param"];
export type ParamList = Schemas["ParamList"];
export type Sprite = Schemas["Sprite"];
export type SpriteList = Schemas["SpriteList"];
export type DbTableSummary = Schemas["DbTableSummary"];
export type DbTableDetail = Schemas["DbTable"];
export type DbTableList = Schemas["DbTableList"];
export type DbRow = Schemas["DbRow"];
export type DbRowList = Schemas["DbRowList"];
export type Quest = Schemas["Quest"];
export type QuestList = Schemas["QuestList"];
export type Spell = Schemas["Spell"];
export type SpellList = Schemas["SpellList"];
export type Prayer = Schemas["Prayer"];
export type PrayerList = Schemas["PrayerList"];
export type SkillSummary = Schemas["SkillSummary"];
export type SkillDetail = Schemas["Skill"];
export type SkillList = Schemas["SkillList"];
export type SlayerMasterSummary = Schemas["SlayerMasterSummary"];
export type SlayerMasterDetail = Schemas["SlayerMaster"];
export type SlayerMasterList = Schemas["SlayerMasterList"];
export type SlayerTask = Schemas["SlayerTask"];
export type SlayerTaskList = Schemas["SlayerTaskList"];
export type SlayerUnlock = Schemas["SlayerUnlock"];
export type SlayerUnlockList = Schemas["SlayerUnlockList"];
export type MapRegion = Schemas["MapRegion"];
export type MapRegionList = Schemas["MapRegionList"];
export type MapTerrain = Schemas["MapTerrain"];
export type MapLocations = Schemas["MapLocations"];
export type ObjectLocationList = Schemas["ObjectLocationList"];
export type Revision = Schemas["Revision"];

/** Filters shared by the item, NPC and object lists. */
export type ListParams = NonNullable<paths["/items"]["get"]["parameters"]["query"]>;

type Query<P extends keyof paths> = NonNullable<paths[P]["get"]["parameters"]["query"]>;
export type EnumListParams = Query<"/enums">;
export type StructListParams = Query<"/structs">;
export type ParamListParams = Query<"/params">;
export type SpriteListParams = Query<"/sprites">;
export type DbTableListParams = Query<"/dbtables">;
export type DbRowListParams = Query<"/dbrows">;
export type QuestListParams = Query<"/quests">;
export type SpellListParams = Query<"/spells">;
export type PrayerListParams = Query<"/prayers">;
export type SkillListParams = Query<"/skills">;
export type SlayerMasterListParams = Query<"/slayer/masters">;
export type SlayerTaskListParams = Query<"/slayer/tasks">;
export type SlayerUnlockListParams = Query<"/slayer/unlocks">;

export type PageParams = Query<"/map/regions">;
export type PlaneParams = Query<"/map/regions/{id}/terrain">;

export interface RequestOptions {
  signal?: AbortSignal;
}

export interface OsrsApiOptions {
  /** Where the API runs, for example `https://api.example.com`. */
  baseUrl: string;
  /** Sent as `Authorization: Bearer <apiKey>`; only needed when the server sets `API_KEY`. */
  apiKey?: string;
  /** Replaces the global `fetch`, for tests or custom agents. */
  fetch?: (request: Request) => Promise<Response>;
}

/** Thrown for any non-2xx answer. `status` is the HTTP status; `message` is the server's own error text. */
export class OsrsApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "OsrsApiError";
  }
}

function unwrap<T>(result: { data?: T; error?: { error?: string }; response: Response }): T {
  if (result.data !== undefined) return result.data;
  const { response, error } = result;
  throw new OsrsApiError(response.status, error?.error ?? (response.statusText || `HTTP ${response.status}`));
}

export function createOsrsApi({ baseUrl, apiKey, fetch: fetchImpl }: OsrsApiOptions) {
  const client = createClient<paths>({
    baseUrl,
    ...(fetchImpl ? { fetch: fetchImpl } : {}),
    ...(apiKey ? { headers: { Authorization: `Bearer ${apiKey}` } } : {}),
  });

  return {
    revision: async ({ signal }: RequestOptions = {}): Promise<Revision> => unwrap(await client.GET("/revision", { signal })),
    items: {
      list: async (query?: ListParams, { signal }: RequestOptions = {}): Promise<ItemList> =>
        unwrap(await client.GET("/items", { params: { query }, signal })),
      get: async (id: number, { signal }: RequestOptions = {}): Promise<ItemDetail> =>
        unwrap(await client.GET("/items/{id}", { params: { path: { id } }, signal })),
    },
    npcs: {
      list: async (query?: ListParams, { signal }: RequestOptions = {}): Promise<NpcList> =>
        unwrap(await client.GET("/npcs", { params: { query }, signal })),
      get: async (id: number, { signal }: RequestOptions = {}): Promise<NpcDetail> =>
        unwrap(await client.GET("/npcs/{id}", { params: { path: { id } }, signal })),
    },
    objects: {
      list: async (query?: ListParams, { signal }: RequestOptions = {}): Promise<ObjectList> =>
        unwrap(await client.GET("/objects", { params: { query }, signal })),
      get: async (id: number, { signal }: RequestOptions = {}): Promise<ObjectDetail> =>
        unwrap(await client.GET("/objects/{id}", { params: { path: { id } }, signal })),
      /** Everywhere the object is placed on the map. */
      locations: async (id: number, query?: PageParams, { signal }: RequestOptions = {}): Promise<ObjectLocationList> =>
        unwrap(await client.GET("/objects/{id}/locations", { params: { path: { id }, query }, signal })),
    },
    map: {
      regions: async (query?: PageParams, { signal }: RequestOptions = {}): Promise<MapRegionList> =>
        unwrap(await client.GET("/map/regions", { params: { query }, signal })),
      region: async (id: number, { signal }: RequestOptions = {}): Promise<MapRegion> =>
        unwrap(await client.GET("/map/regions/{id}", { params: { path: { id } }, signal })),
      terrain: async (id: number, query?: PlaneParams, { signal }: RequestOptions = {}): Promise<MapTerrain> =>
        unwrap(await client.GET("/map/regions/{id}/terrain", { params: { path: { id }, query }, signal })),
      locations: async (id: number, query?: PlaneParams, { signal }: RequestOptions = {}): Promise<MapLocations> =>
        unwrap(await client.GET("/map/regions/{id}/locations", { params: { path: { id }, query }, signal })),
    },
    enums: {
      list: async (query?: EnumListParams, { signal }: RequestOptions = {}): Promise<EnumList> =>
        unwrap(await client.GET("/enums", { params: { query }, signal })),
      get: async (id: number, { signal }: RequestOptions = {}): Promise<EnumDetail> =>
        unwrap(await client.GET("/enums/{id}", { params: { path: { id } }, signal })),
    },
    structs: {
      list: async (query?: StructListParams, { signal }: RequestOptions = {}): Promise<StructList> =>
        unwrap(await client.GET("/structs", { params: { query }, signal })),
      get: async (id: number, { signal }: RequestOptions = {}): Promise<StructDetail> =>
        unwrap(await client.GET("/structs/{id}", { params: { path: { id } }, signal })),
    },
    params: {
      list: async (query?: ParamListParams, { signal }: RequestOptions = {}): Promise<ParamList> =>
        unwrap(await client.GET("/params", { params: { query }, signal })),
      get: async (id: number, { signal }: RequestOptions = {}): Promise<Param> =>
        unwrap(await client.GET("/params/{id}", { params: { path: { id } }, signal })),
    },
    icons: {
      /** An item's inventory icon. Use this when the server needs an API key, which an `<img>` tag cannot send. */
      png: async (itemId: number, { signal }: RequestOptions = {}): Promise<Blob> =>
        unwrap(await client.GET("/items/{id}/icon.png", { params: { path: { id: itemId } }, parseAs: "blob", signal })),
      /** A URL for an `<img>` tag. Only works when the server needs no API key. */
      url: (itemId: number): string => `${baseUrl.replace(/\/+$/, "")}/items/${itemId}/icon.png`,
    },
    npcImages: {
      /** A picture of an NPC's body, or its chathead. Use this when the server needs an API key. */
      png: async (npcId: number, kind: NpcImageKind = "image", { signal }: RequestOptions = {}): Promise<Blob> =>
        unwrap(await client.GET(`/npcs/{id}/${kind}.png`, { params: { path: { id: npcId } }, parseAs: "blob", signal })),
      /** A URL for an `<img>` tag. Only works when the server needs no API key. */
      url: (npcId: number, kind: NpcImageKind = "image"): string => `${baseUrl.replace(/\/+$/, "")}/npcs/${npcId}/${kind}.png`,
    },
    dbtables: {
      list: async (query?: DbTableListParams, { signal }: RequestOptions = {}): Promise<DbTableList> =>
        unwrap(await client.GET("/dbtables", { params: { query }, signal })),
      get: async (id: number, { signal }: RequestOptions = {}): Promise<DbTableDetail> =>
        unwrap(await client.GET("/dbtables/{id}", { params: { path: { id } }, signal })),
    },
    dbrows: {
      list: async (query?: DbRowListParams, { signal }: RequestOptions = {}): Promise<DbRowList> =>
        unwrap(await client.GET("/dbrows", { params: { query }, signal })),
      get: async (id: number, { signal }: RequestOptions = {}): Promise<DbRow> =>
        unwrap(await client.GET("/dbrows/{id}", { params: { path: { id } }, signal })),
    },
    quests: {
      list: async (query?: QuestListParams, { signal }: RequestOptions = {}): Promise<QuestList> =>
        unwrap(await client.GET("/quests", { params: { query }, signal })),
      get: async (id: number, { signal }: RequestOptions = {}): Promise<Quest> =>
        unwrap(await client.GET("/quests/{id}", { params: { path: { id } }, signal })),
    },
    spells: {
      list: async (query?: SpellListParams, { signal }: RequestOptions = {}): Promise<SpellList> =>
        unwrap(await client.GET("/spells", { params: { query }, signal })),
      get: async (id: number, { signal }: RequestOptions = {}): Promise<Spell> =>
        unwrap(await client.GET("/spells/{id}", { params: { path: { id } }, signal })),
    },
    prayers: {
      list: async (query?: PrayerListParams, { signal }: RequestOptions = {}): Promise<PrayerList> =>
        unwrap(await client.GET("/prayers", { params: { query }, signal })),
      get: async (id: number, { signal }: RequestOptions = {}): Promise<Prayer> =>
        unwrap(await client.GET("/prayers/{id}", { params: { path: { id } }, signal })),
    },
    skills: {
      list: async (query?: SkillListParams, { signal }: RequestOptions = {}): Promise<SkillList> =>
        unwrap(await client.GET("/skills", { params: { query }, signal })),
      get: async (id: number, { signal }: RequestOptions = {}): Promise<SkillDetail> =>
        unwrap(await client.GET("/skills/{id}", { params: { path: { id } }, signal })),
    },
    slayer: {
      masters: {
        list: async (query?: SlayerMasterListParams, { signal }: RequestOptions = {}): Promise<SlayerMasterList> =>
          unwrap(await client.GET("/slayer/masters", { params: { query }, signal })),
        get: async (id: number, { signal }: RequestOptions = {}): Promise<SlayerMasterDetail> =>
          unwrap(await client.GET("/slayer/masters/{id}", { params: { path: { id } }, signal })),
      },
      tasks: {
        list: async (query?: SlayerTaskListParams, { signal }: RequestOptions = {}): Promise<SlayerTaskList> =>
          unwrap(await client.GET("/slayer/tasks", { params: { query }, signal })),
        get: async (id: number, { signal }: RequestOptions = {}): Promise<SlayerTask> =>
          unwrap(await client.GET("/slayer/tasks/{id}", { params: { path: { id } }, signal })),
      },
      unlocks: {
        list: async (query?: SlayerUnlockListParams, { signal }: RequestOptions = {}): Promise<SlayerUnlockList> =>
          unwrap(await client.GET("/slayer/unlocks", { params: { query }, signal })),
        get: async (id: number, { signal }: RequestOptions = {}): Promise<SlayerUnlock> =>
          unwrap(await client.GET("/slayer/unlocks/{id}", { params: { path: { id } }, signal })),
      },
    },
    sprites: {
      list: async (query?: SpriteListParams, { signal }: RequestOptions = {}): Promise<SpriteList> =>
        unwrap(await client.GET("/sprites", { params: { query }, signal })),
      get: async (id: number, { signal }: RequestOptions = {}): Promise<Sprite> =>
        unwrap(await client.GET("/sprites/{id}", { params: { path: { id } }, signal })),
      /** The image of one frame. Use this when the server needs an API key, which an `<img>` tag cannot send. */
      png: async (id: number, frame = 0, { signal }: RequestOptions = {}): Promise<Blob> =>
        unwrap(await client.GET("/sprites/{id}/{frame}.png", { params: { path: { id, frame } }, parseAs: "blob", signal })),
      /** A URL for an `<img>` tag. Only works when the server needs no API key. */
      pngUrl: (id: number, frame = 0): string => `${baseUrl.replace(/\/+$/, "")}/sprites/${id}/${frame}.png`,
    },
  };
}

export type OsrsApi = ReturnType<typeof createOsrsApi>;
