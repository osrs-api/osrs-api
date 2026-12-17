export interface OpenRs2Cache {
  id: number;
  scope: string;
  game: string;
  environment: string;
  language: string;
  timestamp: string | null;
  indexes: number;
  valid_indexes: number;
  groups: number;
  valid_groups: number;
  disk_store_valid: boolean;
  builds: { major: number; minor: number | null }[];
}

export interface Revision {
  id: number;
  build: number;
}

export const OPENRS2_CACHES_URL = "https://archive.openrs2.org/caches.json";

export const USER_AGENT = "osrs-api (open-source OSRS static data API)";

export function isCompleteLiveOsrsCache(cache: OpenRs2Cache): boolean {
  return (
    cache.game === "oldschool" &&
    cache.environment === "live" &&
    cache.language === "en" &&
    cache.disk_store_valid &&
    cache.valid_indexes === cache.indexes &&
    cache.valid_groups === cache.groups
  );
}

export function revisionOf(cache: OpenRs2Cache): Revision {
  return { id: cache.id, build: cache.builds[0]?.major ?? 0 };
}

/** OpenRS2 ids follow import order, not game time: an old cache added later gets a higher id. The game build comes first. */
export function isNewer(a: Revision, b: Revision): boolean {
  return a.build !== b.build ? a.build > b.build : a.id > b.id;
}

/** OpenRS2 may list a revision before its upload finishes, so incomplete ones are skipped until they are whole. */
export function pickLatestCache(caches: OpenRs2Cache[]): OpenRs2Cache | undefined {
  return caches
    .filter(isCompleteLiveOsrsCache)
    .reduce<OpenRs2Cache | undefined>(
      (latest, cache) => (!latest || isNewer(revisionOf(cache), revisionOf(latest)) ? cache : latest),
      undefined,
    );
}

export function diskStoreUrl(cache: Pick<OpenRs2Cache, "scope" | "id">): string {
  return `https://archive.openrs2.org/caches/${cache.scope}/${cache.id}/disk.zip`;
}

export async function fetchCaches(url = OPENRS2_CACHES_URL, fetchImpl: typeof fetch = fetch): Promise<OpenRs2Cache[]> {
  const response = await fetchImpl(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(30_000) });
  if (!response.ok) {
    throw new Error(`OpenRS2 caches.json returned ${response.status}`);
  }
  return (await response.json()) as OpenRs2Cache[];
}
