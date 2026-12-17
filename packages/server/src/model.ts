export type EntityType = "item" | "npc" | "object";

export type ItemKind = "item" | "noted" | "placeholder" | "stack_variant" | "unnamed";
export type TransformableKind = "shell" | "unnamed";
export type EntityKind = ItemKind | TransformableKind | "npc" | "object";

/** The kind of an entity that stands on its own, and so is what list endpoints return by default. */
export const BASE_KIND: Record<EntityType, EntityKind> = { item: "item", npc: "npc", object: "object" };

export const KINDS: Record<EntityType, readonly EntityKind[]> = {
  item: ["item", "noted", "placeholder", "stack_variant", "unnamed"],
  npc: ["npc", "shell", "unnamed"],
  object: ["object", "shell", "unnamed"],
};

export const RELATION_TYPES = [
  "noted_form",
  "unnoted_form",
  "placeholder",
  "placeholder_of",
  "stack_variant",
  "stack_variant_of",
  "transforms_to",
  "transforms_from",
] as const;

export type RelationType = (typeof RELATION_TYPES)[number];

export const COLLECTIONS: Record<string, EntityType> = { items: "item", npcs: "npc", objects: "object" };
export const DEFAULT_LIMIT = 50;
export const MAX_LIMIT = 500;

/** What must hold for the relation to apply: a stack size, or the value of the varbit/varp that picks the child. */
export interface Condition {
  minQuantity?: number;
  varbit?: number;
  varp?: number;
  value?: number;
  otherwise?: true;
}

export interface Relation {
  type: EntityType;
  from: number;
  relation: RelationType;
  to: number;
  condition?: Condition;
}

export interface Entity {
  type: EntityType;
  id: number;
  name: string | null;
  kind: EntityKind;
  data: Record<string, unknown>;
}
