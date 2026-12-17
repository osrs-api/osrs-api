# osrs-api

An open source, self-hostable REST API for Old School RuneScape static game data: items, NPCs, objects and more, decoded straight from the game cache.

> **Status: early.** Items, NPCs and objects are served from a local database you build from a cache you supply; the automatic OpenRS2 download and update loop are not written yet. See the [roadmap](#roadmap).

This project is not affiliated with or endorsed by Jagex Ltd. Old School RuneScape is a trademark of Jagex Ltd.

## Run it

Until the automatic download lands, decode a cache directory you already have (for example an OpenRS2 `disk.zip`, unpacked) into the data volume, then start the server:

```bash
docker compose run --rm -v /path/to/cache:/cache:ro --entrypoint node server --no-warnings dist/load.js /cache /data/osrs.db
docker compose up -d server
curl "localhost:3000/items?name=Abyssal%20whip&kind=all"
```

Endpoints: `GET /items`, `/npcs`, `/objects` (filters `name`, `q`, `kind`, `limit`, `offset`), `GET /{items,npcs,objects}/:id`, `GET /revision`, `GET /health`. Noted items, placeholders and transforming NPCs/objects are described in [docs/variants.md](docs/variants.md).

## How it works

- **No game data is bundled or redistributed.** The container downloads the latest complete cache revision from the [OpenRS2 archive](https://archive.openrs2.org) and decodes it locally, so every deployment reads Jagex's data directly and stays current on its own.
- The server polls OpenRS2 and only adopts a revision once it reports itself complete, so it handles the delay between a game update and the cache upload.
- Data lives in one SQLite file on the `/data` volume.

### Optional: item icons

Item icons are rendered from cache models by RuneLite's own rasterizer, which needs a JVM, so it is a separate image rather than part of the Node server.

```bash
docker compose --profile icons run --rm icons
```

It reads the cache from the shared `/data` volume and writes 36x32 PNGs to `/data/images/items`. About 32,000 icons take roughly 90 seconds and 1.3 GB of memory at the default `-Xmx1g`. The cache directory must be mounted writable (RuneLite opens the files read-write, but does not modify them).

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
| `services/icon-renderer` | Optional Java icon renderer built on RuneLite's `net.runelite:cache` |
| `SPIKE.md` | Findings from decoding a real cache: what is in it, what is not, and how it was verified |
| `spike/` | Throwaway scripts behind those findings |

## Roadmap

1. Items, NPCs and objects, SQLite loading and automatic updates
2. Typed TypeScript client and React hooks, generated from the OpenAPI spec
3. Game tables (enums, structs, params) and UI sprites
4. Item icons wired into the server
5. Quests, spells, prayers, skills and slayer data
6. Map terrain and object placements

Out of scope for now: NPC drop tables, max hits, immunities and spawn locations. These are not in the game cache.

## Licence

MIT. See [LICENSE](LICENSE).
