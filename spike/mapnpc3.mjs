import { readFileSync } from "node:fs";
import { loadCache, NPC, DBRow, GameVal, Item } from "@abextm/cache2/node";
const W = "/tmp/claude-1000/s/541203518590/scratchpad/wiki";
const mons = JSON.parse(readFileSync(`${W}/monsters.json`));
const cache = await loadCache("data/cache/cache");
const npcs = new Map((await NPC.all(cache)).map((n) => [n.id, n]));
const items = new Map((await Item.all(cache)).map((i) => [i.id, i]));
const joined = []; for (const m of mons) for (const id of m.id ?? []) { const n = npcs.get(Number(id)); if (n) joined.push([m, n]); }

// p46 -> item names
const bone = new Map(); for (const [, n] of joined) { const v = n.params.get(46); if (v !== undefined) bone.set(v, (bone.get(v) || 0) + 1); }
console.log("p46 top items:", [...bone].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, c]) => `${k}=${items.get(k)?.name ?? "?"}(${c})`).join(", "));

// p26 cross-tab with wiki attack_style (first style)
const xt = new Map(); for (const [m, n] of joined) { const p = n.params.get(26); const s = (m.attack_style ?? [])[0] ?? "none"; const k = `p26=${p}`; const g = xt.get(k) ?? new Map(); g.set(s, (g.get(s) || 0) + 1); xt.set(k, g); }
for (const [k, g] of [...xt].sort()) console.log(k, [...g].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([s, c]) => `${s}:${c}`).join(" "));

// slayer: p50 vs slayer_task rows
const rows = (await DBRow.all(cache)).filter((r) => r.table === 113);
const ids = rows.map((r) => r.values[0]?.[0]);
const rn = await GameVal.all(cache, 9);
console.log("slayer_task c0 sample:", ids.slice(0, 12).join(","), "| contains 42?", ids.includes(42), "46?", ids.includes(46), "41?", ids.includes(41));
const row42 = rows.find((r) => r.values[0]?.[0] === 42);
if (row42) console.log("row for task id 42:", rn.get(row42.id)?.name, row42.values.map((c, i) => c?.length ? `c${i}=${c.join("|")}` : null).filter(Boolean).join(" ").slice(0, 300));

// wiki slayer_level vs slayer_task min_stat_requirement_all for joined p50
let ok = 0, n2 = 0;
const byId = new Map(rows.map((r) => [r.values[0]?.[0], r]));
for (const [m, n] of joined) { const t = n.params.get(50); if (t === undefined || typeof m.slayer_level !== "number" || m.slayer_level <= 1) continue; const r = byId.get(t); if (!r) continue; n2++; const req = r.values[2] ?? []; let lvl = null; for (let i = 0; i + 1 < req.length; i += 2) if (req[i + 1] === 18) lvl = req[i]; if (lvl === m.slayer_level) ok++; }
console.log("slayer level via p50->slayer_task.min_stat_requirement_all(skill 18):", ok, "/", n2);

// NPC category vs wiki attribute
const attr = new Map(); for (const [m, n] of joined) { const a = (m.attribute ?? []).slice().sort().join(","); const g = attr.get(n.category) ?? new Map(); g.set(a, (g.get(a) || 0) + 1); attr.set(n.category, g); }
console.log("NPC.category groups:", attr.size); let pure = 0, tot = 0; for (const g of attr.values()) { pure += Math.max(...g.values()); tot += [...g.values()].reduce((a, b) => a + b, 0); } console.log("category purity vs wiki attribute:", (pure / tot).toFixed(2));
console.log([...attr].filter(([c]) => c > 0).sort((a, b) => [...b[1].values()].reduce((x, y) => x + y) - [...a[1].values()].reduce((x, y) => x + y)).slice(0, 6).map(([c, g]) => `cat ${c}: ${[...g].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([s, k]) => `${s || "(none)"}:${k}`).join(" ")}`).join("\n"));
