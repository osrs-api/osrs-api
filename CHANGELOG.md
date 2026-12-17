# Changelog

All notable changes to this project are documented in this file.

## [Unreleased]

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
