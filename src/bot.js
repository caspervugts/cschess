// Simpele bot die één kant speelt. Puur: geen DOM/canvas.
//
// Eerlijk: de bot gebruikt alleen wat zijn team mag weten — eigen units, zijn eigen ghosts
// (state.lastSeen[team]) en de bom. Hij kijkt niet naar echte vijandposities.
//
// T-bot:  kiest een site, loopt erheen (planter + escorts, soms een lurker op de andere site),
//         plant de bom en bewaakt hem daarna.
// CT-bot: verdeelt zich 2–1 over de sites en houdt posities vast (stilstaan = bonus). Schuift
//         één unit door als er vijanden bij de zwakke site gezien zijn. Bom geplant → erheen en defusen.

import { field, canThrow } from "./field.js";
import { isWalkable } from "./map.js";
import { moveBudget, sprintLimit } from "./config.js";
import { canPlant, canDefuse } from "./rules.js";
import { directions, plannedFacing } from "./facing.js";
import { weaponRange } from "./weapons.js";
import { distance, visibleTiles } from "./los.js";

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const key = (p) => `${p.x},${p.y}`;
const same = (a, b) => a.x === b.x && a.y === b.y;

/** Geheugen dat de bot tussen rondes bewaart (per partij). */
export function createBotMemory() {
  return {};
}

/**
 * Vul path/action in voor alle levende units van `team`.
 * @param rng  functie () → [0,1)
 * @param mem  object uit createBotMemory(), wordt aangevuld
 */
export function planBot(state, map, team, rng, mem) {
  const units = state.units.filter((u) => u.alive && u.team === team);
  for (const u of units) { u.path = []; u.sprint = false; u.action = null; u.aim = null; u.smokeTarget = null; }
  if (!units.length) return;

  mem.sites ??= siteTiles(map);
  mem.noise ??= {};
  for (const u of units) mem.noise[u.id] ??= makeNoise(map, rng);

  const normal = moveBudget(state);
  const ctx = { state, map, rng, mem, steps: sprintLimit(state,units[0]) || normal };
  if (team === "T") planT(ctx, units);
  else planCT(ctx, units);

  // Geluid levert alleen grove zones op. Benut resterende punten voor stille stappen.
  const heard = state.heard[team];
  let thrown = false;
  for (const u of units) {
    if (u.action) continue;
    u.sprint = u.path.length > normal;
    const spare = u.sprint ? 0 : Math.min(u.path.length, normal - u.path.length);
    for (let i = 0; i < spare; i++) u.path[u.path.length - 1 - i].quiet = true;
    if (!thrown && !state.bomb && state.grenades[team] && !state.clouds.length &&
        u.path.length >= 3 && heard.some(p => distance(p,u) < 6)) {
      const pos = u.path[2];
      if (canThrow(map,u,pos)) {
        u.smokeTarget = {x:pos.x,y:pos.y};
        u.path = [];
        thrown = true;
      }
    }
  }
  map = field(map, state.clouds);
  // Bewaak een vrije zichtlijn, bij voorkeur richting het andere team of een ghost.
  for (const u of units) {
    const end = u.path.at(-1) ?? u;
    const range = weaponRange(u, state.config.range);
    const forward = team === "T" ? "N" : "S";
    let best = -1;
    const auto = plannedFacing(u);
    for (const facing of Object.keys(directions)) {
      const tiles = visibleTiles(map, { ...end, facing }, range);
      let score = (facing === forward ? 3 : 0) + (facing === auto ? 2 : 0);
      for (const tile of tiles) {
        const [x, y] = tile.split(",").map(Number);
        if (isWalkable(map, x, y)) score++;
      }
      for (const zone of heard) {
        if (tiles.has(key({x:Math.round(zone.x), y:Math.round(zone.y)}))) score += 6;
      }
      for (const ghost of Object.values(state.lastSeen[team])) {
        if (tiles.has(key(ghost))) score += 12;
      }
      if (score > best) { best = score; u.aim = facing; }
    }
  }
}

// ---------------------------------------------------------------- T

function planT(ctx, units) {
  const { state, map, rng, mem } = ctx;
  const bomb = state.bomb;

  if (bomb && !bomb.defused && !bomb.exploded) {
    // Bom ligt: posities rond de bom innemen en vasthouden.
    const posts = postsAround(mem.sites[bomb.site], bomb, 1, 4, units.length, rng);
    assignAndMove(ctx, units, posts);
    return;
  }

  mem.target ??= rng() < 0.5 ? "A" : "B";
  const site = mem.sites[mem.target];
  mem.plantTile ??= pick(interior(site, map), rng) ?? pick(site, rng);

  // Planter: blijft dezelfde zolang hij leeft, anders de dichtstbijzijnde.
  let planter = units.find((u) => u.id === mem.planter);
  if (!planter) {
    planter = closest(units, mem.plantTile);
    mem.planter = planter.id;
  }

  // Eén keer per partij: misschien een lurker naar de andere site sturen.
  if (mem.lurker === undefined) {
    const others = units.filter((u) => u !== planter);
    mem.lurker = others.length >= 2 && rng() < 0.35 ? pick(others, rng).id : null;
    if (mem.lurker) {
      const otherSite = mem.sites[mem.target === "A" ? "B" : "A"];
      mem.lurkTile = pick(otherSite, rng);
    }
  }

  // Planter: op de doel-site? dan planten, anders erheen.
  const onTargetSite = site.some((t) => same(t, planter));
  if (onTargetSite && canPlant(map, state, planter)) {
    planter.action = "plant";
  } else {
    planter.path = route(ctx, planter, mem.plantTile);
  }

  // Lurker houdt de andere site in de gaten.
  const lurker = units.find((u) => u.id === mem.lurker && u !== planter);
  if (lurker) lurker.path = route(ctx, lurker, mem.lurkTile);

  // Escorts: dicht bij de planter blijven, op weg naar plekken rond de plant-tegel.
  const escorts = units.filter((u) => u !== planter && u !== lurker);
  const posts = postsAround(site, mem.plantTile, 1, 3, escorts.length, rng);
  assignAndMove(ctx, escorts, posts, { maxAhead: planter });
}

// ---------------------------------------------------------------- CT

function planCT(ctx, units) {
  const { state, map, rng, mem } = ctx;
  const bomb = state.bomb;

  if (bomb && !bomb.defused && !bomb.exploded) {
    // Bom ligt: dichtstbijzijnde gaat defusen, de rest dekt hem.
    const sorted = [...units].sort((a, b) => routeLength(ctx, a, bomb) - routeLength(ctx, b, bomb));
    const [defuser, ...rest] = sorted;
    if (canDefuse(state, defuser)) defuser.action = "defuse";
    else defuser.path = route(ctx, defuser, bomb);
    const posts = postsAround(mem.sites[bomb.site], bomb, 1, 3, rest.length, rng);
    assignAndMove(ctx, rest, posts);
    return;
  }

  // Eerste ronde: verdeling 2–1 over de sites, vaste posten.
  if (!mem.posts) {
    const heavy = rng() < 0.5 ? "A" : "B";
    const light = heavy === "A" ? "B" : "A";
    const plan = units.map((_, i) => (i < Math.ceil(units.length * 2 / 3) ? heavy : light));
    mem.posts = {};
    const used = new Set();
    for (const [i, u] of units.entries()) {
      const tile = pick(mem.sites[plan[i]].filter((t) => !used.has(key(t))), rng);
      used.add(key(tile));
      mem.posts[u.id] = { site: plan[i], tile };
    }
  }

  // Doorschuiven: vijand gezien bij de site met de minste verdedigers.
  const ghosts = Object.values(state.lastSeen.CT).filter((g) => g.round >= state.round - 1);
  const count = (s) => units.filter((u) => mem.posts[u.id]?.site === s).length;
  for (const g of ghosts) {
    const threatened = nearestSite(mem.sites, g);
    const other = threatened === "A" ? "B" : "A";
    if (count(threatened) < count(other) && count(other) > 1) {
      const mover = closest(units.filter((u) => mem.posts[u.id]?.site === other), g);
      mem.posts[mover.id] = { site: threatened, tile: pick(mem.sites[threatened], rng) };
      break;
    }
  }

  for (const u of units) {
    mem.posts[u.id] ??= { site: "A", tile: pick(mem.sites.A, rng) }; // vangnet
    u.path = route(ctx, u, mem.posts[u.id].tile);
  }
}

// ---------------------------------------------------------------- helpers

/** Zet units zo eerlijk mogelijk op posten (dichtstbijzijnde eerst) en loop erheen. */
function assignAndMove(ctx, units, posts, opts = {}) {
  const free = [...posts];
  const order = [...units].sort((a, b) => nearestDist(a, free) - nearestDist(b, free));
  for (const u of order) {
    if (!free.length) break;
    free.sort((a, b) => distance(u, a) - distance(u, b));
    const post = free.shift();
    let path = route(ctx, u, post);
    // Escorts niet te ver vóór de planter uit laten lopen.
    if (opts.maxAhead && path.length) {
      const leadDist = routeLength(ctx, opts.maxAhead, post);
      const myDist = routeLength(ctx, u, post);
      if (myDist < leadDist - 1) path = path.slice(0, Math.max(0, path.length - 2));
    }
    u.path = path;
  }
}

/** Kortste route (met per-unit ruis, zodat units verschillende wegen nemen), afgekapt op de stappen van deze ronde. */
function route(ctx, unit, target) {
  if (same(unit, target)) return [];
  const full = dijkstra(ctx.map, unit, target, ctx.mem.noise[unit.id]);
  return full.slice(0, ctx.steps);
}

function routeLength(ctx, unit, target) {
  if (same(unit, target)) return 0;
  return dijkstra(ctx.map, unit, target, ctx.mem.noise[unit.id]).length || Infinity;
}

/** Dijkstra over beloopbare tegels; kosten per tegel = 1 × ruis. Geeft pad zonder starttegel. */
function dijkstra(map, from, to, noise) {
  const dist = new Map([[key(from), 0]]);
  const prev = new Map();
  const open = [{ x: from.x, y: from.y, d: 0 }];
  const goal = key(to);

  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (open[i].d < open[bi].d) bi = i;
    const cur = open.splice(bi, 1)[0];
    const ck = key(cur);
    if (cur.d > dist.get(ck)) continue;
    if (ck === goal) break;
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!isWalkable(map, nx, ny)) continue;
      const nk = `${nx},${ny}`;
      const nd = cur.d + (noise?.[ny * map.width + nx] ?? 1);
      if (nd < (dist.get(nk) ?? Infinity)) {
        dist.set(nk, nd);
        prev.set(nk, ck);
        open.push({ x: nx, y: ny, d: nd });
      }
    }
  }

  if (!prev.has(goal)) return [];
  const path = [];
  for (let k = goal; k !== key(from); k = prev.get(k)) {
    const [x, y] = k.split(",").map(Number);
    path.unshift({ x, y });
  }
  return path;
}

/** Ruis per tegel (1.0–1.5): vaste "voorkeursroute" per unit voor de hele partij. */
function makeNoise(map, rng) {
  return Array.from({ length: map.width * map.height }, () => 1 + rng() * 0.5);
}

function siteTiles(map) {
  const sites = { A: [], B: [] };
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const z = map.tiles[y][x].zone;
      if (z === "site_A") sites.A.push({ x, y });
      if (z === "site_B") sites.B.push({ x, y });
    }
  }
  return sites;
}

/** Site-tegels zonder muur ernaast (wat meer in het midden). */
function interior(site, map) {
  return site.filter((t) => DIRS.every(([dx, dy]) => isWalkable(map, t.x + dx, t.y + dy)));
}

/** `n` verschillende site-tegels op afstand [min, max] van `center` (willekeurig gekozen). */
function postsAround(site, center, min, max, n, rng) {
  let pool = site.filter((t) => { const d = distance(t, center); return d >= min && d <= max; });
  if (pool.length < n) pool = site.filter((t) => !same(t, center));
  return shuffle(pool, rng).slice(0, n);
}

function nearestSite(sites, p) {
  const d = (s) => Math.min(...sites[s].map((t) => distance(t, p)));
  return d("A") <= d("B") ? "A" : "B";
}

function closest(units, p) {
  return units.reduce((best, u) => (distance(u, p) < distance(best, p) ? u : best));
}

function nearestDist(u, tiles) {
  return tiles.length ? Math.min(...tiles.map((t) => distance(u, t))) : Infinity;
}

function pick(list, rng) {
  return list.length ? list[Math.floor(rng() * list.length)] : undefined;
}

function shuffle(list, rng) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
