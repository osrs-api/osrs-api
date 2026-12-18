# Game tables

The cache holds a lot of data that is not an item, NPC or object. Three kinds of it are served as read-only tables.

## Enums

`GET /enums`, `GET /enums/:id`

An enum maps keys to values: the skills in order, the runes a spell needs, the items a shop sells. The list gives each enum's key type, value type and size; the detail gives every entry, ordered by key. Filter the list with `keyType` and `valueType`.

Enum 55, for example, has `keyType: item` and `valueType: int`: item ids on the left, a number on the right.

## Structs

`GET /structs`, `GET /structs/:id`

A struct is a bag of param values, with no name of its own. Interfaces, quests, music tracks and many other things point at a struct by id. The detail lists each param with its id, its type and its value. `GET /structs?param=506` finds the structs that set param 506.

## Params

`GET /params`, `GET /params/:id`

A param is a typed slot. Its definition says what type of value it holds, whether it is a members param and what the default is. Items, NPCs and objects carry `params` keyed by param id, and so do structs; this is where those ids are explained. Filter the list with `type`.

## Types

Enum keys and values and param values have a type: `int`, `string`, `bool`, or a reference to another kind of thing. A value of type `item`, `npc`, `obj`, `enum`, `struct` or `sprite` is that thing's id, so you can follow it to `/items/:id`, `/enums/:id` and so on. Reference types that this API does not serve yet (such as `widget` or `stat`) are still plain numbers.

A few type characters the decoder has no name for come out as `unknown_<code>`.

## Notes

- 64-bit values are written as strings. None exist in the cache today.
- Where the cache stores the text `null` as a default (10 string params and 43 enums do), it is returned as that text. It means "no default".
- The tables are decoded from the same revision as everything else and are replaced with it.
