import { keepPreviousData, useQuery, type UseQueryOptions, type UseQueryResult } from "@tanstack/react-query";
import { createContext, useContext, type ReactNode } from "react";
import type {
  EnumDetail,
  EnumList,
  EnumListParams,
  ItemDetail,
  ItemList,
  ListParams,
  NpcDetail,
  NpcList,
  ObjectDetail,
  ObjectList,
  OsrsApi,
  OsrsApiError,
  Param,
  ParamList,
  ParamListParams,
  Revision,
  DbRow,
  DbRowList,
  DbRowListParams,
  DbTableDetail,
  DbTableList,
  DbTableListParams,
  Quest,
  QuestList,
  QuestListParams,
  Spell,
  SpellList,
  SpellListParams,
  Prayer,
  PrayerList,
  PrayerListParams,
  SkillDetail,
  SkillList,
  SkillListParams,
  SlayerMasterDetail,
  SlayerMasterList,
  SlayerMasterListParams,
  SlayerTask,
  SlayerTaskList,
  SlayerTaskListParams,
  SlayerUnlock,
  SlayerUnlockList,
  SlayerUnlockListParams,
  Sprite,
  SpriteList,
  SpriteListParams,
  StructDetail,
  StructList,
  StructListParams,
  MapLocations,
  MapRegion,
  MapRegionList,
  MapTerrain,
  ObjectLocationList,
  PageParams,
} from "@osrs-api/client";

export type { QuestListParams, SpellListParams, PrayerListParams, SkillListParams, SlayerMasterListParams, SlayerTaskListParams, SlayerUnlockListParams, DbRowListParams, DbTableListParams, EnumListParams, ListParams, OsrsApi, ParamListParams, SpriteListParams, StructListParams } from "@osrs-api/client";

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

function useList<T, P>(
  collection: string,
  params: P | undefined,
  fetcher: (api: OsrsApi, params: P | undefined, signal: AbortSignal) => Promise<T>,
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

export const useEnum = (id: number | undefined, options?: QueryOptions<EnumDetail>) =>
  useGet("enums", id, (api, i, signal) => api.enums.get(i, { signal }), options);

export const useStruct = (id: number | undefined, options?: QueryOptions<StructDetail>) =>
  useGet("structs", id, (api, i, signal) => api.structs.get(i, { signal }), options);

/** Named for what it fetches, because `useParams` is already React Router's. */
export const useParamDefinition = (id: number | undefined, options?: QueryOptions<Param>) =>
  useGet("params", id, (api, i, signal) => api.params.get(i, { signal }), options);

export const useSprite = (id: number | undefined, options?: QueryOptions<Sprite>) =>
  useGet("sprites", id, (api, i, signal) => api.sprites.get(i, { signal }), options);

export const useEnums = (params?: EnumListParams, options?: QueryOptions<EnumList>) =>
  useList("enums", params, (api, p, signal) => api.enums.list(p, { signal }), options);

export const useStructs = (params?: StructListParams, options?: QueryOptions<StructList>) =>
  useList("structs", params, (api, p, signal) => api.structs.list(p, { signal }), options);

export const useParamDefinitions = (params?: ParamListParams, options?: QueryOptions<ParamList>) =>
  useList("params", params, (api, p, signal) => api.params.list(p, { signal }), options);

export const useDbTable = (id: number | undefined, options?: QueryOptions<DbTableDetail>) =>
  useGet("dbtables", id, (api, i, signal) => api.dbtables.get(i, { signal }), options);

export const useDbRow = (id: number | undefined, options?: QueryOptions<DbRow>) =>
  useGet("dbrows", id, (api, i, signal) => api.dbrows.get(i, { signal }), options);

export const useDbTables = (params?: DbTableListParams, options?: QueryOptions<DbTableList>) =>
  useList("dbtables", params, (api, p, signal) => api.dbtables.list(p, { signal }), options);

export const useDbRows = (params?: DbRowListParams, options?: QueryOptions<DbRowList>) =>
  useList("dbrows", params, (api, p, signal) => api.dbrows.list(p, { signal }), options);

export const useQuest = (id: number | undefined, options?: QueryOptions<Quest>) =>
  useGet("quests", id, (api, i, signal) => api.quests.get(i, { signal }), options);

export const useQuests = (params?: QuestListParams, options?: QueryOptions<QuestList>) =>
  useList("quests", params, (api, p, signal) => api.quests.list(p, { signal }), options);

export const useSpell = (id: number | undefined, options?: QueryOptions<Spell>) =>
  useGet("spells", id, (api, i, signal) => api.spells.get(i, { signal }), options);

export const useSpells = (params?: SpellListParams, options?: QueryOptions<SpellList>) =>
  useList("spells", params, (api, p, signal) => api.spells.list(p, { signal }), options);

export const usePrayer = (id: number | undefined, options?: QueryOptions<Prayer>) =>
  useGet("prayers", id, (api, i, signal) => api.prayers.get(i, { signal }), options);

export const usePrayers = (params?: PrayerListParams, options?: QueryOptions<PrayerList>) =>
  useList("prayers", params, (api, p, signal) => api.prayers.list(p, { signal }), options);

export const useSkill = (id: number | undefined, options?: QueryOptions<SkillDetail>) =>
  useGet("skills", id, (api, i, signal) => api.skills.get(i, { signal }), options);

export const useSkills = (params?: SkillListParams, options?: QueryOptions<SkillList>) =>
  useList("skills", params, (api, p, signal) => api.skills.list(p, { signal }), options);

export const useSlayerMaster = (id: number | undefined, options?: QueryOptions<SlayerMasterDetail>) =>
  useGet("slayer/masters", id, (api, i, signal) => api.slayer.masters.get(i, { signal }), options);

export const useSlayerMasters = (params?: SlayerMasterListParams, options?: QueryOptions<SlayerMasterList>) =>
  useList("slayer/masters", params, (api, p, signal) => api.slayer.masters.list(p, { signal }), options);

export const useSlayerTask = (id: number | undefined, options?: QueryOptions<SlayerTask>) =>
  useGet("slayer/tasks", id, (api, i, signal) => api.slayer.tasks.get(i, { signal }), options);

export const useSlayerTasks = (params?: SlayerTaskListParams, options?: QueryOptions<SlayerTaskList>) =>
  useList("slayer/tasks", params, (api, p, signal) => api.slayer.tasks.list(p, { signal }), options);

export const useSlayerUnlock = (id: number | undefined, options?: QueryOptions<SlayerUnlock>) =>
  useGet("slayer/unlocks", id, (api, i, signal) => api.slayer.unlocks.get(i, { signal }), options);

export const useSlayerUnlocks = (params?: SlayerUnlockListParams, options?: QueryOptions<SlayerUnlockList>) =>
  useList("slayer/unlocks", params, (api, p, signal) => api.slayer.unlocks.list(p, { signal }), options);

export const useSprites = (params?: SpriteListParams, options?: QueryOptions<SpriteList>) =>
  useList("sprites", params, (api, p, signal) => api.sprites.list(p, { signal }), options);

export const useMapRegions = (params?: PageParams, options?: QueryOptions<MapRegionList>) =>
  useList("map/regions", params, (api, p, signal) => api.map.regions(p, { signal }), options);

export const useMapRegion = (id: number | undefined, options?: QueryOptions<MapRegion>) =>
  useGet("map/regions", id, (api, i, signal) => api.map.region(i, { signal }), options);

/** Every floor, unless `plane` picks one. */
export const useMapTerrain = (id: number | undefined, plane?: number, options?: QueryOptions<MapTerrain>) =>
  useGet(`map/terrain/${plane ?? "all"}`, id, (api, i, signal) => api.map.terrain(i, { plane }, { signal }), options);

export const useMapLocations = (id: number | undefined, plane?: number, options?: QueryOptions<MapLocations>) =>
  useGet(`map/locations/${plane ?? "all"}`, id, (api, i, signal) => api.map.locations(i, { plane }, { signal }), options);

export const useObjectLocations = (id: number | undefined, params?: PageParams, options?: QueryOptions<ObjectLocationList>) =>
  useGet(`objects/locations/${params?.limit ?? ""}/${params?.offset ?? ""}`, id, (api, i, signal) => api.objects.locations(i, params, { signal }), options);

export function useRevision(options: QueryOptions<Revision> = {}): UseQueryResult<Revision, OsrsApiError> {
  const api = useOsrsApi();
  return useQuery({ staleTime: 60_000, ...options, queryKey: ["osrs-api", "revision"], queryFn: ({ signal }) => api.revision({ signal }) });
}
