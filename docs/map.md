# Map

The world's ground and the objects standing on it, decoded from the cache.

| Endpoint | Returns |
|---|---|
| `GET /map/regions` | Which regions exist (`limit`, `offset`) |
| `GET /map/regions/:id` | One region and how many objects it holds |
| `GET /map/regions/:id/terrain` | Every tile of the region (`plane`) |
| `GET /map/regions/:id/locations` | Every object placed in the region (`plane`) |
| `GET /objects/:id/locations` | Everywhere one object is placed (`limit`, `offset`) |

## Coordinates

`x` grows to the east, `y` to the north and `plane` is the floor, 0 to 3. The world is cut into regions of 64x64 tiles, and a region's id is `x * 256 + y`:

```ts
const regionId = (worldX: number, worldY: number) => ((worldX >> 6) << 8) | (worldY >> 6);
regionId(3222, 3218); // 12850, Lumbridge
```

## Terrain

Each array of a floor has 4096 entries. The tile `(dx, dy)`, counted from the region's south-west corner, is at index `dx * 64 + dy`.

- `heights`: the height of the tile's south-west corner. **More negative is higher.** Most ground tiles store no height, and the server generates it the same way the game does.
- `underlays`, `overlays`: ids of the cache's floor definitions, or null. Their colours and textures are not served yet.
- `shapes`, `rotations`: how the overlay covers the tile.
- `settings`: bit flags. 1 blocked, 2 bridge, 4 under a roof, 8 drawn a floor lower, 16 hidden from the minimap.

## Placed objects

- `x`, `y`: the south-west tile the object covers. Its size is `width` and `length` on [`/objects/:id`](../README.md), swapped when `orientation` is 1 or 3.
- `type`: which slot of the tile it fills: walls 0 to 3 and 9, wall decorations 4 to 8, ordinary objects 10 and 11, roofs 12 to 21, ground decorations 22.
- Placements name the object the cache places. For one that changes with game state, follow its [`transforms_to` relations](variants.md).
- `plane` is the stored floor. Where `settings` has the bridge flag on plane 1, the game shows and collides that column one floor lower.

NPC and item spawns are not in the cache, so they are not here.
