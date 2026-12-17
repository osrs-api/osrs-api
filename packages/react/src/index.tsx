import { keepPreviousData, useQuery, type UseQueryOptions, type UseQueryResult } from "@tanstack/react-query";
import { createContext, useContext, type ReactNode } from "react";
import type {
  ItemDetail,
  ItemList,
  ListParams,
  NpcDetail,
  NpcList,
  ObjectDetail,
  ObjectList,
  OsrsApi,
  OsrsApiError,
  Revision,
} from "@osrs-api/client";

export type { ListParams, OsrsApi } from "@osrs-api/client";

/** Game data changes about weekly and the server lets clients keep it for 5 minutes, so do not refetch sooner. */
const STALE_MS = 5 * 60 * 1000;

const OsrsApiContext = createContext<OsrsApi | undefined>(undefined);

/** Makes `client` (from `createOsrsApi`) available to the hooks. Put it inside your `QueryClientProvider`. */
export function OsrsApiProvider({ client, children }: { client: OsrsApi; children: ReactNode }) {
  return <OsrsApiContext.Provider value={client}>{children}</OsrsApiContext.Provider>;
}

export function useOsrsApi(): OsrsApi {
  const client = useContext(OsrsApiContext);
  if (!client) throw new Error("Wrap your app in <OsrsApiProvider client={createOsrsApi({ baseUrl })}> to use osrs-api hooks");
  return client;
}

/** The usual react-query options, minus the ones these hooks set for you. */
export type QueryOptions<T> = Omit<UseQueryOptions<T, OsrsApiError>, "queryKey" | "queryFn">;

function useGet<T>(
  collection: string,
  id: number | undefined,
  fetcher: (api: OsrsApi, id: number, signal: AbortSignal) => Promise<T>,
  options: QueryOptions<T> = {},
): UseQueryResult<T, OsrsApiError> {
  const api = useOsrsApi();
  return useQuery({
    staleTime: STALE_MS,
    ...options,
    queryKey: ["osrs-api", collection, "get", id],
    queryFn: ({ signal }) => fetcher(api, id!, signal),
    enabled: id !== undefined && (options.enabled ?? true),
  });
}

function useList<T>(
  collection: string,
  params: ListParams | undefined,
  fetcher: (api: OsrsApi, params: ListParams | undefined, signal: AbortSignal) => Promise<T>,
  options: QueryOptions<T> = {},
): UseQueryResult<T, OsrsApiError> {
  const api = useOsrsApi();
  return useQuery({
    staleTime: STALE_MS,
    placeholderData: keepPreviousData,
    ...options,
    queryKey: ["osrs-api", collection, "list", params ?? {}],
    queryFn: ({ signal }) => fetcher(api, params, signal),
  });
}

/** Pass `undefined` while the id is not known yet and nothing is fetched. */
export const useItem = (id: number | undefined, options?: QueryOptions<ItemDetail>) =>
  useGet("items", id, (api, i, signal) => api.items.get(i, { signal }), options);

export const useNpc = (id: number | undefined, options?: QueryOptions<NpcDetail>) =>
  useGet("npcs", id, (api, i, signal) => api.npcs.get(i, { signal }), options);

export const useObject = (id: number | undefined, options?: QueryOptions<ObjectDetail>) =>
  useGet("objects", id, (api, i, signal) => api.objects.get(i, { signal }), options);

/** While a new page or filter loads, the previous result stays in `data` and `isPlaceholderData` is true. */
export const useItems = (params?: ListParams, options?: QueryOptions<ItemList>) =>
  useList("items", params, (api, p, signal) => api.items.list(p, { signal }), options);

export const useNpcs = (params?: ListParams, options?: QueryOptions<NpcList>) =>
  useList("npcs", params, (api, p, signal) => api.npcs.list(p, { signal }), options);

export const useObjects = (params?: ListParams, options?: QueryOptions<ObjectList>) =>
  useList("objects", params, (api, p, signal) => api.objects.list(p, { signal }), options);

export function useRevision(options: QueryOptions<Revision> = {}): UseQueryResult<Revision, OsrsApiError> {
  const api = useOsrsApi();
  return useQuery({ staleTime: 60_000, ...options, queryKey: ["osrs-api", "revision"], queryFn: ({ signal }) => api.revision({ signal }) });
}
