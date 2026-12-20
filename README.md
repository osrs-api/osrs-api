# osrs-api

An open source, self-hostable REST API for Old School RuneScape static game data: items, NPCs, objects and more, decoded straight from the game cache.

> **Status: early.** Items, NPCs, objects, enums, structs, params and interface sprites are served and kept up to date automatically. See the [roadmap](#roadmap).

This project is not affiliated with or endorsed by Jagex Ltd. Old School RuneScape is a trademark of Jagex Ltd.

## Run it

```bash
docker compose up -d server
curl localhost:3000/health
curl "localhost:3000/items?name=Abyssal%20whip&kind=all"
```

On first start the server downloads the latest complete cache (about 215 MB) and decodes it, which takes a minute or two. Until then data routes answer 503 and `/health` works. After that it checks every 6 hours and swaps in new revisions without a restart.

**Resources:** give the container at least 1 GB of memory and about 1 GB of free disk. Decoding peaks at roughly 1 GB in a separate process that exits afterwards. With a fresh download, a 1 GB limit worked in my test and 832 MB did not. Disk use is about 360 MB once loaded and rises during an update, while the old and new revisions and the download coexist. If the container is too small, `/revision` shows `lastCheckResult: failed` with `killed by SIGKILL, usually out of memory`.

| Variable | Default | |
|---|---|---|
| `PORT` | `3000` | |
| `DATA_DIR` | `data` (`/data` in the image) | Database and cache live here |
| `DB_PATH` | `$DATA_DIR/osrs.db` | |
| `UPDATE_INTERVAL_HOURS` | `6` | `0` turns updates off; build the database yourself with `load` |
| `API_KEY` | none | Require `Authorization: Bearer <key>` on data routes. Comma-separate several keys to rotate them |
| `RATE_LIMIT_PER_MINUTE` | `0` (off) | Requests per client address per minute, answered with `429` and `Retry-After` |
| `TRUST_PROXY_HOPS` | `0` | Reverse proxies in front of the server. Set it (usually `1`) or every client shares the proxy's address. Only set it when the proxy is the only way in, see below |
| `CORS_ORIGIN` | `*` | Comma-separated allowed origins |

`/health`, `/docs` and `/openapi.json` never need a key; `/health` is never rate limited. The limiter keeps its counts in memory, so with several replicas each enforces the limit separately.

**Behind a proxy:** with `TRUST_PROXY_HOPS` set, the limiter trusts the last `X-Forwarded-For` entry. If clients can also reach the server directly, they can send any value there and are never limited. The sample `docker-compose.yml` publishes port 3000 on every interface, so when you put a proxy in front, publish it on loopback only (`"127.0.0.1:3000:3000"`) or keep it on a private network.

`GET /revision` also shows how the last update check went: `lastCheckedAt`, `lastCheckResult` (`updated`, `up-to-date`, `no-complete-cache` or `failed`) and `lastError` after a failure. It works before the first load too. If you run this for others, alert on `failed` or on an old `lastCheckedAt`. A weekly GitHub workflow (`smoke.yml`) starts the image against the real archive for the same reason.

Interactive docs are at `/docs` and the OpenAPI 3.1 spec at `/openapi.json`. The docs page loads its UI script from jsDelivr (version-pinned and integrity-checked), so it needs internet access in the browser; the spec does not.

Endpoints: `GET /items`, `/npcs`, `/objects` (filters `name`, `q`, `kind`, `limit`, `offset`), `GET /{items,npcs,objects}/:id`, `GET /enums`, `/structs`, `/params`, `/sprites`, `/dbtables`, `/dbrows`, `/quests`, `/spells`, `/prayers`, `/skills`, `/slayer/{masters,tasks,unlocks}` and their `/:id`, `GET /map/regions`, `/map/regions/:id/{terrain,locations}`, `/objects/:id/locations`, `GET /sprites/:id/:frame.png`, `GET /items/:id/icon.png`, `GET /npcs/:id/{image,chathead}.png`, `GET /revision`, `GET /health`, `GET /docs`. Noted items, placeholders and transforming NPCs/objects are described in [docs/variants.md](docs/variants.md); enums, structs, params and sprites in [docs/game-tables.md](docs/game-tables.md); quests, spells, prayers, skills and slayer in [docs/guides.md](docs/guides.md); the map in [docs/map.md](docs/map.md).

Items, NPCs and objects carry `internalName`, the game developers' own identifier (`fake_mindrune`), which tells apart things that share a name.

Data responses carry an `ETag` and `Cache-Control: max-age=300` (`public`, or `private` when an API key is set), so browsers and CDNs can reuse them and revalidate with `If-None-Match` for an empty `304`. This saves bandwidth; the server still runs the query to compute the tag.

## How it works

- **No game data is bundled or redistributed.** The container downloads the latest complete cache revision from the [OpenRS2 archive](https://archive.openrs2.org) and decodes it locally, so every deployment reads Jagex's data directly and stays current on its own.
- The server polls OpenRS2 and only adopts a revision once it reports itself complete, so it handles the delay between a game update and the cache upload. A new revision is decoded into a fresh database that replaces the live one in a single rename; if anything fails, the previous data keeps serving and the next check retries.
- The extracted cache stays in `/data/cache/<id>` (`/data/cache/current` points at it) for the optional icon renderer.
- Data lives in one SQLite file on the `/data` volume, rebuilt in a few seconds per revision.

### Optional: item icons and NPC images

Item icons, NPC pictures and chatheads are rendered from cache models by RuneLite's own rasterizer, which needs a JVM, so it is a separate image rather than part of the Node server.

```bash
docker compose --profile icons run --rm icons
```

It reads the cache from the shared `/data` volume and writes 36x32 item icons to `/data/images/items`, NPC pictures to `/data/images/npcs` and chatheads to `/data/images/chatheads`. A full run (about 32,000 icons, 14,000 NPC pictures and 8,700 chatheads) takes around five minutes and 1.3 GB of memory at the default `-Xmx1g`. The cache directory must be mounted writable (RuneLite opens the files read-write, but does not modify them).

The server serves them at `GET /items/:id/icon.png`, `GET /npcs/:id/image.png` and `GET /npcs/:id/chathead.png`. NPCs are drawn in the first frame of their standing animation; for skeletal animations the renderer reads the game's files itself, using the layouts documented by [rs-map-viewer](https://github.com/dennisdev/rs-map-viewer). The renderer does not run by itself: run it again after a game update, or new things have no picture and changed ones keep the old one. Until you do, the server logs a warning after each update check.

## Using it from TypeScript

```bash
npm install @osrs-api/client           # any JS runtime with fetch
npm install @osrs-api/react @tanstack/react-query   # React hooks
```

```tsx
import { createOsrsApi } from "@osrs-api/client";
import { OsrsApiProvider, useItem } from "@osrs-api/react";

const client = createOsrsApi({ baseUrl: "https://your-osrs-api.example.com" });

function Whip() {
  const { data, error } = useItem(4151);
  return <p>{error ? error.message : data?.name}</p>;
}
// <QueryClientProvider ...><OsrsApiProvider client={client}><Whip /></OsrsApiProvider></QueryClientProvider>
```

The types come from the OpenAPI spec, so a result is `ItemDetail`, not `any`. Enums, structs, params and sprites have `list` and `get` methods and hooks too. See each package's README for the full API.

## Development

Requires Node 22.13+ (for the built-in `node:sqlite`) and [pnpm](https://pnpm.io). The icon renderer additionally needs a JDK 17+.

```bash
pnpm install
pnpm typecheck && pnpm test && pnpm build
pnpm --filter @osrs-api/server load <cacheDir> data/osrs.db
pnpm --filter @osrs-api/server dev
```

Tests that read a real cache are skipped unless `OSRS_CACHE_DIR` points at one.

Layout:

| Path | What |
|---|---|
| `packages/server` | The API (Hono, TypeScript) |
| `packages/client` | `@osrs-api/client`: typed client. `src/schema.ts` is generated from the server's OpenAPI spec; run `pnpm --filter @osrs-api/client generate` after changing the API, and CI fails if it is stale |
| `packages/react` | `@osrs-api/react`: React Query hooks on top of the client |
| `services/icon-renderer` | Optional Java icon renderer built on RuneLite's `net.runelite:cache` |
| `SPIKE.md` | Findings from decoding a real cache: what is in it, what is not, and how it was verified. The scripts behind it were removed; they are in git history before 0.4.2 |

## Roadmap

1. Items, NPCs and objects, SQLite loading and automatic updates
2. Typed TypeScript client and React hooks, generated from the OpenAPI spec (built, published to npm)
3. Game tables (enums, structs, params) and UI sprites (built)
4. Item icons, served from the renderer's output (built)
5. Quests, spells, prayers, skills and slayer data (built)
6. Map terrain and object placements (built)

Out of scope for now: NPC drop tables, max hits, immunities and spawn locations. These are not in the game cache.

## Licence

MIT. See [LICENSE](LICENSE).
