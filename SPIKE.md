# Cache survey (2026-12-17)

Cache: OpenRS2 id 2807, build 243, 2026-12-16, complete (all indexes/groups valid, 0 keys needed).
Decoder: `@abextm/cache2` 0.1.11. Ground truth for verification: OSRS Wiki Bucket API, pulled once into a scratch folder, never stored in the repo.
"Agreement" below = share of joined rows (wiki row joined to cache entry by id, wiki value non-zero) where cache value == wiki value; misses are mostly wiki/variant drift.

## Performance and size
- `disk.zip` 214 MB (20 s), 244 MB unpacked. OpenRS2 `caches.json` is 1.4 MB, cache-control 15 min.
- Items 35,096 / NPCs 17,028 / objects 63,947 / enums 2,626 / structs 3,300 / params 1,172 / DB rows 17,261 / DB tables 157 decode in ~1.7 s. All 2,964 map regions parse in 0.8 s.
- Memory: peak RSS ~790 MB with everything loaded. **cache2 keeps decrypted archives around**: scanning every map region without releasing memory exhausted a 4 GB heap. The real build must process one type at a time and drop archive data after use.
- `X.all()` drops files that are 1 byte long (`00` = empty placeholder). Verified these are all empty (3,369 enums, 1,612 params, 752 structs, 118 DB tables), so nothing is lost.
- OpenRS2 rebuilds a revision within hours (2806 and 2807 share build 243). Pick the highest id with valid == total.

## Answer: max hit
Not in the cache and not derivable. NPC max hit is set per attack by the game server; no NPC param matches wiki max_hit across 4,334 rows. Player max hit is a calculation (level + bonuses + prayers) and belongs in a calculator on top of this data.

## Items (params, verified against 5,314 wiki rows)
| param | meaning | agreement |
|---|---|---|
| 0,1,2,3,4 | stab / slash / crush / magic / ranged attack | 93-95% |
| 5,6,7,8,9 | stab / slash / crush / magic / ranged defence | 93-95% |
| 10 | melee strength | 96% |
| 11 | prayer bonus | 97% |
| 12 (fallback 189) | ranged strength | 75% alone, ~92% combined |
| 299 | magic damage, stored x10 (50 = 5%) | 208/221 |
| 14 | weapon attack speed (default 4) | 82% |
| 434 / 436 | skill id / level requirement (435/437 = second requirement) | seen on whip, scimitar, platebody |
| 258 | probably weapon category (unverified) | |
Also: `weight` (grams) 95%, `price` 97%, high alchemy = floor(price x 0.6) 99%. **GE buy limit is not in the cache.**
- Spells are items: 207 items carry param 601 (name), 602 (description), 597 (sprite), runes in 365-368.
- Prayers are items named "Null": params 1752 name, 1753 level, 1754 description, 1755-1757 sprites.
- 17,159 items are named "null", 4,735 noted and 10,154 placeholder variants. API must filter these by default, but prayers/spells must not be dropped by that filter.

## NPCs
Direct fields: hitpoints 90%, attack/strength/defence/ranged/magic levels 93-97%, combatLevel 94%, size 98%.
Params: 3 magic atk, 4 ranged atk, 5/6/7/8 stab/slash/crush/magic def (92-94%), 10 melee strength (93%), 12 ranged strength (91%), 65 magic damage (89%), 14 attack speed (**default 4 when absent**, 91%), 26 primary attack style (0 stab, 1 slash, 2 crush, 4 ranged, 5 magic), 46 bones item dropped (default 526), 50 slayer task id (links to DB table `slayer_task`, e.g. 42 = abyssal demons), 510 string name for bosses.
- Variants: 2,622 NPCs are transform shells (`multiChildren` switched by varbit/varp), 2,940 are named "null", 2,016 names are shared by several ids (Vorkath has 6 ids, only 2 fightable). The API needs explicit variant handling.
- `category` (e.g. 274 undead, 347 dragon, 92% purity vs wiki attributes) has **no names in the cache**; keep a small maintained id -> name table.

### Confirmed NOT in the cache (wiki-only)
NPC max hit, NPC melee attack bonus, NPC ranged defence (light/standard/heavy), poison/venom/freeze immunity and resistance, thrall/cannon/burn immunity, elemental weakness, drop tables, GE buy limit, respawn time, **NPC spawn locations**.

## Self-describing data
- GameVal (index 24) names things: items (`abyssal_whip`), NPCs, objects, varbits, DB rows, sprites, interfaces. For DB tables it also gives **column names** (`quest.releasedate`).
- DB tables (157) include: `quest` (224 rows, 50 columns: dates, requirements, rewards, difficulty, length), `slayer_task` (164), `slayer_master_task` (361), `slayer_area`, `slayer_unlock`, `skill_features` (3,502), `action` (2,243), `omnishop_stock_data` (337), clue helpers (~2,300 rows), `furniture`, `fairyring`, `teleport_generic`, `music`, Sailing tables, Leagues tables. Far more than planned.
- Not decoded by cache2: models, textures, varbits/varps, sequences beyond Animation, map terrain and locs.

## Maps
- Index 5, archive id = region (x*256+y), 2,964 regions, 5 files each, **no keys needed**.
- File 1 = object placements, decoded with the standard loc format: 5,069,746 placements, 0 unknown object ids. File 0 = terrain (not parsed yet).
- Files 3/4 are empty in nearly all regions: no NPC spawn data.

## Images
- Sprites: 8,833 groups, named via GameVal, decoded to PNG successfully (palette to RGBA; cache2's `asImageData` needs browser `ImageData`, write our own converter).
- Item icons: **already solved in `ardy-host/splash-helper-backend/scripts/item-icons`** (headless Java around RuneLite's `net.runelite:cache` `ItemSpriteFactory`, BSD-2-Clause, plus a TS script that downloads the cache from OpenRS2 with retries, and a scheduled workflow). No TypeScript port needed.
  - Verified against cache 2807 (copy run from scratchpad, repo untouched): 32,265 named-item icons, 36x32 PNG, 127 MB total. 16 threads/default heap: 61 s, 7.3 GB RSS. `-Xmx1g` + 4 CPUs: 86 s, 1.3 GB RSS, byte-identical output. Visually checked abyssal whip and twisted bow.
  - Gotchas: needs JDK 11+ and Gradle (downloads from repo.runelite.net); logs thousands of harmless "revision mismatch" warnings on OpenRS2 disk stores; only the 36x32 inventory size; skips "Null"-named items (prayers).
  - Licence: the existing Java file is a port of RuneProfile's `scripts/item-icons`; GitHub detects **no licence** on that repo (unconfirmed beyond that). For a public MIT repo, write a fresh ~100-line wrapper against RuneLite's BSD-2 API rather than copying that file. The TS download/retry code is ours and reusable.
  - Lesson already learned in that repo: running the render inside the Docker image build was unreliable, so it moved to a scheduled job. Same reasoning applies here.

## What this changes in the plan
1. Wiki module not needed for stats; still needed (if ever) for drops, max hit, immunities, weaknesses, GE limit. Stays out of v1.
2. Add DB-table-driven resources: quests, slayer, skill features, shops. Schema should expose them generically from GameVal names.
3. Spells/prayers come from item params, so they get their own resource mappers.
4. Mapping tables (param ids, NPC category names) are the only hand-maintained data; each entry needs a verification test against known items/NPCs.
5. Item icons reuse the existing Java renderer as an optional, separate JDK-based step (not in the Node image); see Images.
6. Map scope shrinks to terrain + object placements (no spawns).
7. Memory discipline in the decode pipeline is a hard requirement.
