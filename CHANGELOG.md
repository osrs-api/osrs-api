# Changelog

All notable changes to this project are documented in this file.

## [Unreleased]

## [0.19.1] - 2026-12-20
### Changed
- `@osrs-api/client` and `@osrs-api/react` are version 0.2.0, with types for `internalName` and `include=values`.

## [0.19.0] - 2026-12-20
### Added
- `/enums?include=values` returns each enum's values with the list, so they no longer take a request per enum.

## [0.18.0] - 2026-12-20
### Added
- Items, NPCs and objects have `internalName`, the game's own identifier from the cache. Existing databases are rebuilt on the next start.

## [0.17.0] - 2026-12-19
### Added
- Search database rows by part of their name with `/dbrows?q=`.

## [0.16.2] - 2026-12-19
### Changed
- The README says the client and React hooks are published to npm.

## [0.16.1] - 2026-12-19
### Fixed
- List the map hooks in the React package README.

## [0.16.0] - 2026-12-19
### Added
- The map: the ground of every region and the objects placed on it, plus a lookup of everywhere an object stands, with client methods and React hooks. The database is rebuilt on first start and grows to about 120 MB.

### Changed
- Loading now needs more than 832 MB of memory; give the container at least 1 GB.

## [0.15.0] - 2026-12-19
### Added
- NPCs with skeletal animations are now drawn in their idle pose instead of the model's rest pose. Run the renderer again to replace their pictures.

## [0.14.1] - 2026-12-19
### Fixed
- NPC pictures showed the model's rest pose, often a T-pose, instead of the standing animation. Run the renderer again to replace them.

## [0.14.0] - 2026-12-19
### Added
- The icon renderer also draws NPC pictures and chatheads, served at `/npcs/:id/image.png` and `/npcs/:id/chathead.png`, with client methods. Run the renderer again after upgrading; a custom command now takes `/data/images` rather than `/data/images/items`.

## [0.13.0] - 2026-12-18
### Added
- Quests, spells, prayers, skills with their level unlocks, and slayer masters, tasks and unlocks, with client methods and React hooks. The database is rebuilt on first start.

## [0.12.0] - 2026-12-18
### Added
- The game's database tables are served at `/dbtables` and `/dbrows`, with client methods and React hooks. The database is rebuilt on first start after upgrading.

## [0.11.0] - 2026-12-18
### Added
- The server logs a warning when the item icons were rendered from a different cache than the one loaded. Icons rendered before this version count as outdated until the renderer is run again.

## [0.10.0] - 2026-12-18
### Added
- The server serves item icons made by the icon renderer at `/items/{id}/icon.png`, and `@osrs-api/client` has `icons.png()` and `icons.url()`.

## [0.9.0] - 2026-12-18
### Added
- `@osrs-api/client` has `enums`, `structs`, `params` and `sprites`, with `sprites.png()` for the image as a `Blob` and `sprites.pngUrl()` for an `<img>` tag. `@osrs-api/react` has matching hooks (`useEnum`, `useStruct`, `useParamDefinition`, `useSprite` and their list forms).

### Changed
- The OpenAPI spec names the param and sprite schemas `Param` and `Sprite`.

## [0.8.0] - 2026-12-18
### Added
- Interface sprites are decoded from the cache and served at `/sprites` and `/sprites/:id`, with every frame as a PNG at `/sprites/:id/:frame.png`. Sprites can be found by `name` or `q`.

### Changed
- The cache decoder's JavaScript heap is capped at 450 MB, which cuts its peak memory by a quarter. Even so, decoding sprites raises the container memory a fresh download needs: 832 MB worked in testing and 800 MB did not, where 768 MB worked before. A decode that hits the cap now fails with a message that says so.

## [0.7.0] - 2026-12-18
### Added
- Enums, structs and params are decoded from the cache and served at `/enums`, `/structs` and `/params`, with filters by type, and `/structs?param=` to find the structs that set a param. See `docs/game-tables.md`.

### Changed
- The database schema is now version 2, so an existing database is rebuilt from the kept cache on the next start. Decoding peaks at about 830 MB.

## [0.6.1] - 2026-12-18
### Added
- A security policy that points to GitHub's private vulnerability reporting, and weekly Dependabot updates for npm, GitHub Actions, Docker and Gradle.

## [0.6.0] - 2026-12-18
### Added
- `@osrs-api/client`, a typed client whose types are generated from the OpenAPI spec, and `@osrs-api/react`, React Query hooks on top of it. Neither is published to npm yet.
- CI fails when the generated client types no longer match the server's OpenAPI spec.

### Changed
- The OpenAPI spec names its list, detail and revision response schemas, so generated clients get readable types.

## [0.5.0] - 2026-12-18
### Added
- Item, NPC and object responses carry an `ETag` and a five-minute `Cache-Control`, and answer `If-None-Match` with an empty `304` that keeps the CORS and rate limit headers. Responses are `private` when an API key is set.

## [0.4.2] - 2026-12-18
### Changed
- Removed the throwaway analysis scripts in `spike/`. `SPIKE.md` keeps the findings, and the scripts remain in git history.

## [0.4.1] - 2026-12-18
### Fixed
- A decoding run killed for lack of memory now reports "killed by SIGKILL, usually out of memory" instead of an unrelated SQLite warning, and the loader no longer prints that warning.

### Changed
- The README states the memory and disk the server needs, and warns that `TRUST_PROXY_HOPS` is only safe when the proxy is the only way in.

## [0.4.0] - 2026-12-18
### Added
- `/revision` reports when the last update check ran and whether it failed (`lastCheckedAt`, `lastCheckResult`, `lastError`), and it now answers before the first data load so a failed first download is visible.
- A weekly GitHub workflow that starts the image against the real OpenRS2 archive and checks it loads and serves data, so a game update that breaks the decoder is noticed early.

## [0.3.2] - 2026-12-18
### Fixed
- The database now records a schema version, and a database made by an older version of the server is rebuilt on the next start instead of being kept until the next game update.

## [0.3.1] - 2026-12-18
### Fixed
- The updater no longer moves to an older game version when OpenRS2 imports an old cache late; it now compares the game build before the OpenRS2 id. Existing databases are rebuilt once so they record their build.
- A failed update is retried after 10 minutes instead of waiting for the full interval, so a bad first start no longer leaves the API without data for hours.
- An empty or damaged database file no longer blocks updates. It is treated as not loaded, answers 503, and is rebuilt. New databases are flushed to disk before replacing the old one.

## [0.3.0] - 2026-12-17
### Added
- Interactive API docs at `/docs` and an OpenAPI 3.1 spec at `/openapi.json`.
- Optional API key (`API_KEY`, bearer token, several keys allowed) and per-client rate limit (`RATE_LIMIT_PER_MINUTE`, `TRUST_PROXY_HOPS`) for public deployments.
- CORS is open to all origins by default and can be limited with `CORS_ORIGIN`.

## [0.2.0] - 2026-12-17
### Added
- The server downloads the newest complete revision from OpenRS2 on first start, then checks every 6 hours (`UPDATE_INTERVAL_HOURS`, `0` to turn off) and swaps in new revisions without a restart. A failed update keeps the previous data serving.
- The extracted cache is kept at `/data/cache/current` for the icon renderer.

### Changed
- `/data` is now configured with `DATA_DIR`; `DB_PATH` still overrides the database location.

## [0.1.0] - 2026-12-17
### Added
- Items, NPCs and objects are decoded from a game cache into SQLite and served at `/items`, `/npcs` and `/objects` (list with filters and paging, and by id), plus `/revision`.
- Variant model: noted items, placeholders, stack-size variants and transforming NPCs/objects get a `kind` and typed `relations` with conditions; see `docs/variants.md`.
- `load` command that builds the database from a cache directory.

### Changed
- The server requires Node 22.13 or newer, because it uses the built-in `node:sqlite` instead of a native SQLite package.

## [0.0.1] - 2026-12-17
### Added
- Monorepo scaffold: pnpm workspace, API server skeleton with a health endpoint and OpenRS2 revision selection, an optional Java item-icon renderer, Dockerfiles, a compose file and CI.
- `SPIKE.md` with the findings from decoding a real game cache.
