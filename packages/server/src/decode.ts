import type { GameValID } from "@abextm/cache2";
import { DBRow, DBTable, Enum, GameVal, Item, loadCache, NPC, Obj, Param, Sprites, Struct } from "@abextm/cache2/node";
import type { Entity, Relation } from "./model.js";
import { buildGuides } from "./guides.js";
import { buildDbTables, buildTables, type GameTables } from "./tables.js";
import { classifyItems, classifyTransformable, cleanName, itemRelations, transformRelations } from "./variants.js";

type ParamValue = string | number | bigint;

export function paramsToObject(params: ReadonlyMap<number, ParamValue>): Record<string, string | number> {
  return Object.fromEntries([...params].map(([id, value]) => [id, typeof value === "bigint" ? value.toString() : value]));
}

const OPTION_SLOTS = 5;

/** The gameval group that names sprites; the cache lists the groups only by number. */
const SPRITE_GAMEVAL_GROUP = 12;
const DBROW_GAMEVAL_GROUP = 9;
const DBTABLE_GAMEVAL_GROUP = 10;

export function optionTexts(ops: ReadonlyMap<number, { text: string | null }>): (string | null)[] {
  return Array.from({ length: OPTION_SLOTS }, (_, slot) => ops.get(slot)?.text ?? null);
}

export interface DecodedEntities {
  entities: Entity[];
  relations: Relation[];
}

export interface DecodedCache extends DecodedEntities {
  tables: GameTables;
}

/**
 * The cache leaves a noted or placeholder copy with its template's values (name "null", cost 1, ...);
 * the game shows the base item's identity instead, so copies report that.
 */
function copyFields(item: Item, byId: Map<number, Item>) {
  const noted = item.noteTemplate > 0;
  if (!noted && item.placeholderTemplate <= 0) return undefined;
  const base = byId.get(noted ? item.noteLinkedItem : item.placeholderLinkedItem);
  const template = byId.get(noted ? item.noteTemplate : item.placeholderTemplate);
  if (!base || !template) return undefined;
  const tradeRules = noted ? base : template;
  return {
    name: base.name,
    fields: {
      cost: base.price,
      members: base.isMembers,
      tradeable: tradeRules.isTradeable,
      grandExchangeable: tradeRules.isGrandExchangable,
      stackable: template.isStackable,
    },
  };
}

export function buildEntities(items: Item[], npcs: NPC[], objects: Obj[]): DecodedEntities {
  const itemKinds = classifyItems(items);
  const itemsById = new Map(items.map((item) => [item.id, item]));
  const entities: Entity[] = [
    ...items.map((item): Entity => {
      const copy = copyFields(item, itemsById);
      return {
        type: "item",
        id: item.id,
        name: cleanName(copy ? copy.name : item.name),
        kind: itemKinds.get(item.id) ?? "item",
        data: {
          examine: item.examine,
          members: item.isMembers,
          tradeable: item.isTradeable,
          grandExchangeable: item.isGrandExchangable,
          stackable: item.isStackable,
          cost: item.price,
          weight: item.weight,
          inventoryOptions: item.inventoryOps,
          category: item.category,
          params: paramsToObject(item.params),
          ...copy?.fields,
        },
      };
    }),
    ...npcs.map((npc): Entity => ({
      type: "npc",
      id: npc.id,
      name: cleanName(npc.name),
      kind: classifyTransformable(npc, "npc"),
      data: {
        size: npc.size,
        combatLevel: npc.combatLevel,
        hitpoints: npc.hitpoints,
        attack: npc.attack,
        strength: npc.strength,
        defence: npc.defence,
        ranged: npc.ranged,
        magic: npc.magic,
        options: optionTexts(npc.ops),
        category: npc.category,
        minimapVisible: npc.isMinimapVisible,
        params: paramsToObject(npc.params),
      },
    })),
    ...objects.map((object): Entity => ({
      type: "object",
      id: object.id,
      name: cleanName(object.name),
      kind: classifyTransformable(object, "object"),
      data: {
        width: object.width,
        length: object.length,
        options: optionTexts(object.ops),
        blocksProjectile: object.blocksProjectile,
        category: object.category,
        params: paramsToObject(object.params),
      },
    })),
  ];
  const relations = [...itemRelations(items), ...transformRelations("npc", npcs), ...transformRelations("object", objects)];
  return { entities, relations };
}

export async function decodeCache(cacheDir: string): Promise<DecodedCache> {
  const cache = await loadCache(cacheDir);
  const items = await Item.all(cache);
  const decoded = buildEntities(items, await NPC.all(cache), await Obj.all(cache));
  const spriteNames = new Map([...(await GameVal.all(cache, SPRITE_GAMEVAL_GROUP as GameValID))].map(([id, { name }]) => [id, name]));
  const tables = {
    ...buildTables(await Enum.all(cache), await Struct.all(cache), await Param.all(cache), await Sprites.all(cache), spriteNames),
    ...buildDbTables(
      await DBTable.all(cache),
      await DBRow.all(cache),
      await GameVal.all(cache, DBTABLE_GAMEVAL_GROUP as GameValID),
      await GameVal.all(cache, DBROW_GAMEVAL_GROUP as GameValID),
    ),
  };
  return { ...decoded, tables: { ...tables, guides: buildGuides({ ...tables, guides: [] }, items) } };
}
