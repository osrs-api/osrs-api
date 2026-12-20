# @osrs-api/client

A typed client for the [osrs-api](https://github.com/osrs-api/osrs-api) Old School RuneScape data API: items, NPCs and objects decoded from the game cache. The types are generated from the server's OpenAPI spec, so they match what the API returns.

```bash
npm install @osrs-api/client
```

```ts
import { createOsrsApi, OsrsApiError } from "@osrs-api/client";

const api = createOsrsApi({ baseUrl: "https://your-osrs-api.example.com" });

const whips = await api.items.list({ name: "Abyssal whip" });
const whip = await api.items.get(4151);
whip.relations; // the noted copy, the placeholder, ...

try {
  await api.npcs.get(999999);
} catch (error) {
  if (error instanceof OsrsApiError && error.status === 404) console.log(error.message);
}
```

- `api.items`, `api.npcs` and `api.objects` each have `list(filters?)` and `get(id)`. Filters are `name`, `q`, `kind`, `limit` and `offset`.
- `api.enums`, `api.structs`, `api.params` and `api.sprites` have the same `list` and `get`, each with its own filters (`keyType` and `valueType`, `param`, `type`, `name` and `q`). `api.enums.list({ include: "values" })` adds each enum's values to the list. See the [game tables guide](https://github.com/osrs-api/osrs-api/blob/main/docs/game-tables.md).
- `api.dbtables` and `api.dbrows` read the game's database tables; `api.dbrows.list({ table })` returns whole rows.
- `api.quests`, `api.spells`, `api.prayers`, `api.skills` and `api.slayer.masters`, `.tasks` and `.unlocks` have `list` and `get`. See the [guide routes](https://github.com/osrs-api/osrs-api/blob/main/docs/guides.md).
- Map: `api.map.regions()`, `api.map.terrain(regionId, { plane })`, `api.map.locations(regionId)` and `api.objects.locations(objectId)`.
- NPC pictures: `api.npcImages.png(npcId, "chathead")` and `api.npcImages.url(npcId)` work the same way, with `"image"` (the default) for the whole body.
- Item icons: `api.icons.png(itemId)` gives a `Blob`, and `api.icons.url(itemId)` a URL for an `<img>` tag. The server needs the icon renderer to have run.
- Sprite images: `api.sprites.png(id, frame?)` gives a `Blob` and works with an API key. `api.sprites.pngUrl(id, frame?)` gives a URL for an `<img>` tag, which only works when the server has no API key.
- `api.revision()` reports which game cache the data came from and how the last update went.
- Every method takes `{ signal }` as its last argument for cancellation.
- Pass `apiKey` when the server sets `API_KEY`. Any non-2xx answer throws `OsrsApiError` with `status` and the server's message.
- Noted items, placeholders and transforming NPCs/objects are separate entities linked by `relations`; see the [variants guide](https://github.com/osrs-api/osrs-api/blob/main/docs/variants.md).

Works in browsers and Node 18+ (anything with `fetch`). For React, see `@osrs-api/react`.

MIT licensed. Not affiliated with Jagex Ltd.
