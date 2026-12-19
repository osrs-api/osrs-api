# Quests, spells, prayers, skills and slayer

These routes are put together from the game's database tables and item params, with the cache's codes spelled out. The raw data is at [/dbtables and /dbrows](game-tables.md#database-tables).

| Route | Filters besides `name`, `q`, `limit`, `offset` | Detail route adds |
|---|---|---|
| `/quests` | `type` (`quest`, `miniquest`) | |
| `/spells` | `spellbook` (`standard`, `ancient`, `lunar`, `arceuus`) | |
| `/prayers` | `book` (`standard`, `ruinous`) | |
| `/skills` | | `unlocks`: what each level gives |
| `/slayer/masters` | | `assignments`: tasks, weights and amounts |
| `/slayer/tasks` | | |
| `/slayer/unlocks` | | |

Each has `/:id`.

```bash
curl 'localhost:3000/quests?q=dragon'
curl 'localhost:3000/spells?spellbook=ancient'
curl 'localhost:3000/slayer/masters'
```

## Limits

- Quests have no walkthrough and no item or unlock rewards: only experience and, where the cache records it, quest points (`null` otherwise).
- A spell's `items` are what one cast needs, including a required staff. Staves that stand in for runes are not listed.
- A prayer's drain rate is only in its description.
- Slayer tasks are not linked to the NPCs that count towards them.
- Spell, prayer and skill images are sprites: `/sprites/{spriteId}/0.png`.
