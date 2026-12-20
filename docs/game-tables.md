# Game tables

The cache holds a lot of data that is not an item, NPC or object. Enums, structs and params are served as read-only tables, and the interface sprites as images.

## Enums

`GET /enums`, `GET /enums/:id`

An enum maps keys to values: the skills in order, the runes a spell needs, the items a shop sells. The list gives each enum's key type, value type and size; the detail gives every entry, ordered by key. Filter the list with `keyType` and `valueType`. Add `include=values` to get each enum's values with the list, ordered by key.

Enum 55, for example, has `keyType: item` and `valueType: int`: item ids on the left, a number on the right.

## Structs

`GET /structs`, `GET /structs/:id`

A struct is a bag of param values, with no name of its own. Interfaces, quests, music tracks and many other things point at a struct by id. The detail lists each param with its id, its type and its value. `GET /structs?param=506` finds the structs that set param 506.

## Params

`GET /params`, `GET /params/:id`

A param is a typed slot. Its definition says what type of value it holds, whether it is a members param and what the default is. Items, NPCs and objects carry `params` keyed by param id, and so do structs; this is where those ids are explained. Filter the list with `type`.

## Sprites

`GET /sprites`, `GET /sprites/:id`, `GET /sprites/:id/:frame.png`

Sprites are the 2D images the game's interface is drawn from: stat icons, spell icons, map markers, buttons and borders. The list and the detail give the cache's name for the sprite, its size and its number of frames. The image of a frame is a PNG at `/sprites/:id/:frame.png`, with frames numbered from 0. Find sprites by `name` (exact) or `q` (part of the name), for example `/sprites?q=cross`.

- Every frame of a sprite is a PNG of the sprite's full size, with transparent padding, so frames of one sprite line up when stacked. The game treats black pixels as transparent, and so does this API.
- Names look like `stats_icon,0`: a series of sprites shares a name and the number after the comma is the sprite's place in the series.
- About 650 sprites are blank placeholders, which the cache stores as an empty image. They come out as fully transparent PNGs.
- Item icons and model renders are not sprites. They are a separate step, see the README.
- A browser's `<img>` tag cannot send an `Authorization` header, so with `API_KEY` set an image URL only works from code that adds the header (`fetch`, then a blob URL), or behind a proxy that adds it.

## Types

Enum keys and values and param values have a type: `int`, `string`, `bool`, or a reference to another kind of thing. A value of type `item`, `npc`, `obj`, `enum`, `struct` or `sprite` is that thing's id, so you can follow it to `/items/:id`, `/enums/:id` and so on. Reference types that this API does not serve yet (such as `widget` or `stat`) are still plain numbers.

A few type characters the decoder has no name for come out as `unknown_<code>`.

## Notes

- 64-bit values are written as strings. None exist in the cache today.
- Where the cache stores the text `null` as a default (10 string params and 43 enums do), it is returned as that text. It means "no default".
- The tables are decoded from the same revision as everything else and are replaced with it.

## Database tables

The newer game data, such as quests, slayer tasks and skill unlocks, lives in database tables. `GET /dbtables` lists them (filter by `name` or `q`), and `GET /dbtables/:id` shows a table's columns. `GET /dbrows?table=<id>` returns its rows in full (also filtered by `name` or `q`); `GET /dbrows/:id` returns one.

```bash
curl 'localhost:3000/dbtables?name=quest'
curl 'localhost:3000/dbrows?table=0&limit=5'
```

- A column's `values` are tuples shaped like its `types`: a `[stat, int]` column is `[[8, 35], [4, 30]]`.
- A row lists only the columns it sets. Defaults for the rest are in the table's columns.
- A value of type `dbRow` is another row's id.
- The values are as the cache stores them. Many are bare codes (a quest's `difficulty` is a number) that are not translated.
