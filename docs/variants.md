# Variants

The cache stores several ids for what a player thinks of as one thing. Each id is its own entity with a `kind`, and typed relations connect them, so clients can pick the view they want.

List endpoints return only the base kind (`item`, `npc`, `object`) by default. Pass `kind=all` or a comma list (`kind=noted,placeholder`) for the rest. `GET /:type/:id` works for every kind and includes `relations`.

## Items

| kind | meaning |
|---|---|
| `item` | A real item |
| `noted` | The bank-note form. Name, cost, members and trade rules come from the base item; it always stacks |
| `placeholder` | The greyed-out bank slot. Same identity as the base item; never tradeable |
| `stack_variant` | A different icon shown at a larger stack size (coins, runes) |
| `unnamed` | No name in the cache: spells, prayers and other carriers of `params` |

Relations: `noted_form` / `unnoted_form`, `placeholder` / `placeholder_of`, `stack_variant` / `stack_variant_of`. A stack variant carries `condition: {"minQuantity": n}`.

## NPCs and objects

| kind | meaning |
|---|---|
| `npc`, `object` | A named entity |
| `shell` | A nameless id whose real identity is one of its children, chosen by a varbit or varp |
| `unnamed` | No name and no children |

Relations: `transforms_to` (shell to child) and `transforms_from` (child to shell). The `condition` says when a child applies:

- `{"varbit": 7, "value": 1}`: the child shown while varbit 7 equals 1
- `{"varp": 3, "value": 0}`: same, for a varp
- `{"varbit": 7, "otherwise": true}`: the fallback for any other value

The cache does not say what a varbit means, so conditions are reported as stored.
