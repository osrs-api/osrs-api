# osrs-api

An open source, self-hostable REST API for Old School RuneScape static game data: items, NPCs, objects and more, decoded straight from the game cache.

> **Status: early scaffold.** The server currently exposes only `GET /health`. See the [roadmap](#roadmap).

This project is not affiliated with or endorsed by Jagex Ltd. Old School RuneScape is a trademark of Jagex Ltd.

## Run it

```bash
docker compose up -d server
curl localhost:3000/health
```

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

Requires Node 22+ and [pnpm](https://pnpm.io). The icon renderer additionally needs a JDK 17+.

```bash
pnpm install
pnpm typecheck && pnpm test && pnpm build
pnpm --filter @osrs-api/server dev
```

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
