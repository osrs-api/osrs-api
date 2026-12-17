import type { Condition, EntityKind, ItemKind, Relation } from "./model.js";

export interface ItemLinks {
  id: number;
  name: string | null;
  noteTemplate: number;
  noteLinkedItem: number;
  placeholderTemplate: number;
  placeholderLinkedItem: number;
  stackVariantItems: number[];
  stackVariantQuantities: number[];
}

export interface TransformLinks {
  id: number;
  name: string | null;
  varbit: number;
  varp: number;
  multiChildren: number[];
  oobChild: number;
}

/** The cache stores "no name" as the literal string "null". */
export function cleanName(name: string | null | undefined): string | null {
  return name == null || name === "" || name.toLowerCase() === "null" ? null : name;
}

function stackVariantTargets(items: ItemLinks[]): Set<number> {
  const targets = new Set<number>();
  for (const item of items) {
    for (const variant of item.stackVariantItems) {
      if (variant > 0) targets.add(variant);
    }
  }
  return targets;
}

/** Structural kinds win over "unnamed": a noted copy of a nameless item is still a copy. */
export function classifyItems(items: ItemLinks[]): Map<number, ItemKind> {
  const stackVariants = stackVariantTargets(items);
  return new Map(
    items.map((item): [number, ItemKind] => {
      if (item.noteTemplate > 0) return [item.id, "noted"];
      if (item.placeholderTemplate > 0) return [item.id, "placeholder"];
      if (stackVariants.has(item.id)) return [item.id, "stack_variant"];
      if (cleanName(item.name) === null) return [item.id, "unnamed"];
      return [item.id, "item"];
    }),
  );
}

export function itemRelations(items: ItemLinks[]): Relation[] {
  const relations: Relation[] = [];
  for (const item of items) {
    if (item.noteLinkedItem >= 0) {
      const relation = item.noteTemplate > 0 ? "unnoted_form" : "noted_form";
      relations.push({ type: "item", from: item.id, relation, to: item.noteLinkedItem });
    }
    if (item.placeholderLinkedItem >= 0) {
      const relation = item.placeholderTemplate > 0 ? "placeholder_of" : "placeholder";
      relations.push({ type: "item", from: item.id, relation, to: item.placeholderLinkedItem });
    }
    item.stackVariantItems.forEach((variant, slot) => {
      if (variant <= 0) return;
      const condition: Condition = { minQuantity: item.stackVariantQuantities[slot] ?? 0 };
      relations.push({ type: "item", from: item.id, relation: "stack_variant", to: variant, condition });
      relations.push({ type: "item", from: variant, relation: "stack_variant_of", to: item.id, condition });
    });
  }
  return relations;
}

function hasTransform(entity: TransformLinks): boolean {
  return entity.multiChildren.length > 0 && (entity.varbit >= 0 || entity.varp >= 0);
}

export function classifyTransformable<Base extends "npc" | "object">(entity: TransformLinks, base: Base): EntityKind {
  if (hasTransform(entity)) return "shell";
  return cleanName(entity.name) === null ? "unnamed" : base;
}

/** Slot `i` applies when the shell's varbit/varp equals `i` (-1 slots are empty); `oobChild` covers any other value. */
export function transformRelations(type: "npc" | "object", entities: TransformLinks[]): Relation[] {
  const relations: Relation[] = [];
  for (const shell of entities) {
    if (!hasTransform(shell)) continue;
    const control = shell.varbit >= 0 ? { varbit: shell.varbit } : { varp: shell.varp };
    const link = (child: number, condition: Condition) => {
      relations.push({ type, from: shell.id, relation: "transforms_to", to: child, condition });
      relations.push({ type, from: child, relation: "transforms_from", to: shell.id, condition });
    };
    shell.multiChildren.forEach((child, value) => {
      if (child >= 0) link(child, { ...control, value });
    });
    if (shell.oobChild >= 0) link(shell.oobChild, { ...control, otherwise: true });
  }
  return relations;
}
