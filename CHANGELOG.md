# Changelog

All notable changes to this project are documented in this file.

## [Unreleased]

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
