import { writeFileSync } from "node:fs";
const OUT = process.argv[2];
const UA = "osrs-api-research (open-source cache decoding verification; one-off pull)";
async function pull(bucket, fields, name) {
  const rows = [];
  for (let offset = 0; ; offset += 500) {
    const q = `bucket('${bucket}').select(${fields.map((f) => `'${f}'`).join(",")}).limit(500).offset(${offset}).run()`;
    const u = new URL("https://oldschool.runescape.wiki/api.php");
    u.search = new URLSearchParams({ action: "bucket", format: "json", query: q });
    const r = await fetch(u, { headers: { "User-Agent": UA } });
    const j = await r.json();
    if (j.error) throw new Error(j.error);
    rows.push(...j.bucket);
    console.log(name, offset, j.bucket.length);
    if (j.bucket.length < 500) break;
    await new Promise((r) => setTimeout(r, 1000));
  }
  writeFileSync(`${OUT}/${name}.json`, JSON.stringify(rows));
}
await pull("infobox_monster", ["page_name", "page_name_sub", "id", "combat_level", "hitpoints", "max_hit", "attack_speed", "attack_level", "strength_level", "defence_level", "ranged_level", "magic_level", "magic_attack_bonus", "range_attack_bonus", "stab_attack_bonus", "slash_attack_bonus", "crush_attack_bonus", "stab_defence_bonus", "slash_defence_bonus", "crush_defence_bonus", "magic_defence_bonus", "range_defence_bonus", "light_range_defence_bonus", "standard_range_defence_bonus", "heavy_range_defence_bonus", "attack_bonus", "strength_bonus", "range_strength_bonus", "magic_damage_bonus", "poison_resistance", "venom_resistance", "attribute", "attack_style", "respawn_time", "size", "slayer_level", "slayer_experience", "slayer_category", "magic_resistance", "flat_armour", "freeze_resistance", "elemental_weakness", "elemental_weakness_percent", "thrall_immune", "cannon_immune", "burn_immune", "poisonous", "is_aggressive", "experience_bonus"], "monsters");
await pull("infobox_bonuses", ["page_name", "page_name_sub", "stab_attack_bonus", "slash_attack_bonus", "crush_attack_bonus", "range_attack_bonus", "magic_attack_bonus", "stab_defence_bonus", "slash_defence_bonus", "crush_defence_bonus", "range_defence_bonus", "magic_defence_bonus", "strength_bonus", "ranged_strength_bonus", "prayer_bonus", "magic_damage_bonus", "equipment_slot", "weapon_attack_speed", "weapon_attack_range", "combat_style"], "bonuses");
await pull("infobox_item", ["page_name", "page_name_sub", "item_id", "item_name", "weight", "value", "high_alchemy_value", "tradeable", "buy_limit", "quest", "is_members_only"], "items");
