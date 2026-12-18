import createClient from "openapi-fetch";
import type { components, paths } from "./schema.js";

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
export type Revision = Schemas["Revision"];

/** Filters shared by the item, NPC and object lists. */
export type ListParams = NonNullable<paths["/items"]["get"]["parameters"]["query"]>;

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
    },
  };
}

export type OsrsApi = ReturnType<typeof createOsrsApi>;
