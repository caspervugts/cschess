// Spelregels: een ronde afspelen. Puur: geen DOM/canvas.

import { field, canThrow, footsteps } from "./field.js";
import { canSee, distance, updateLastSeen } from "./los.js";
import { weaponRange, weaponBonus } from "./weapons.js";
import { directionTo, attackAngle } from "./facing.js";
import { modifiers, supporter, total } from "./tactics.js";
import { moveBudget, sprintLimit } from "./config.js";

/** Kan deze unit hier de bom planten? (T, op een bombsite, nog geen bom) */
export function canPlant(map, state, unit) {
  return !!state.config.bomb && unit.alive && unit.team === "T" && !state.bomb
    && (map.tiles[unit.y][unit.x].zone ?? "").startsWith("site_");
}

/** Kan deze unit hier de bom defusen? (CT, op het vakje van de bom) */
export function canDefuse(state, unit) {
  const b = state.bomb;
  return !!b && !b.defused && !b.exploded && unit.alive && unit.team === "CT"
    && unit.x === b.x && unit.y === b.y;
}

/**
 * Speel een ronde af: alle units zetten tegelijk, tick voor tick, één stap van hun pad.
 * Na elke tick: contact-check en duels.
 *
 * Bewegingsregels (docs/04-decisions.md #12):
 * - Teamgenoten kunnen niet op hetzelfde vakje eindigen; geblokkeerde unit wacht die tick.
 *   Twee teamgenoten naar hetzelfde vakje → lagere index gaat voor. Wisselen mag.
 * - Vijanden blokkeren niet; contact wordt een duel.
 * - Stappen die na de laatste tick over zijn, vervallen.
 *
 * Duelregels (docs/02-demo-rules.md, beslissing #13):
 * - Contact = vijand binnen bereik met line of sight, óf zelfde vakje, óf door elkaar heen gelopen.
 * - Duels op volgorde van afstand (dichtstbij eerst); een dode unit vecht niet meer.
 * - Winkans op basis van positie, steun, wapen en stilstand, begrensd op 10–90%.
 * - Beide duellisten stoppen hun pad voor de rest van de ronde.
 *
 * Bom (beslissing #17):
 * - Een unit met actie "plant"/"defuse" staat de hele ronde stil. Leeft hij aan het eind van de
 *   ronde en is hij niet in een duel geweest, dan is het gelukt. Een duel onderbreekt.
 * - Bom ontploft aan het eind van ronde plantedRound + bombRounds, tenzij gedefused.
 *
 * @returns {{ state, frames }} frames[0] = begin, frames[k] = na tick k.
 *   frame = { tick, positions: {id: {x,y,step,alive}}, events: [] }
 */
export function resolveRound(state, map, rng) {
  const next = structuredClone(state);
  const cfg = next.config;
  const units = next.units.filter((u) => u.alive);
  const step = Object.fromEntries(units.map((u) => [u.id, 0]));
  const inDuel = new Set();
  for (const u of units) if (u.action) u.path = []; // planten/defusen = stilstaan

  const terrain = map;
  const throws = [];
  next.heard = {T:[], CT:[]};
  next.clouds = next.clouds.filter(c => c.until >= next.round);
  for (const u of units) {
    const pos = u.smokeTarget;
    if (!pos || u.action || !next.grenades[u.team] || !canThrow(map,u,pos)) continue;
    u.path = [];
    next.grenades[u.team]--;
    next.clouds.push({ x:pos.x, y:pos.y, until:next.round + 1 });
    throws.push({ tick:1, type:"smoke", at:pos });
  }
  map = field(terrain, next.clouds);
  const preparing = new Set();
  const frames = [{ tick: 0, positions: snapshot(units, step), events: [] }];

  // Een langere CT-route geeft andere units geen extra tijd voor geblokkeerde stappen.
  const normal = moveBudget(next);
  let ticks = normal;
  for (const u of units) {
    u.sprint = !!(u.sprint && sprintLimit(next,u) && u.path.length && !u.path.some(p => p.quiet));
    if (u.sprint) ticks = Math.max(ticks, Math.min(u.path.length, moveBudget(next,u)));
  }
  for (let tick = 1; tick <= ticks; tick++) {
    const events = tick === 1 ? [...throws] : [];
    const live = units.filter((u) => u.alive);
    const prev = new Map(live.map((u) => [u, { x: u.x, y: u.y }]));

    // --- 1. Beweging ---
    const wants = new Map();
    for (const u of live) {
      if (tick > moveBudget(next,u)) {
        preparing.delete(u);
        continue;
      }
      const target = u.path[step[u.id]];
      if (target?.quiet && !preparing.has(u)) {
        preparing.add(u);
        continue;
      }
      if (target) wants.set(u, target);
    }

    const blocked = new Set();
    let changed = true;
    while (changed) {
      changed = false;
      for (const [u, target] of wants) {
        if (blocked.has(u)) continue;
        const clash = live.some((o) => {
          if (o === u || o.team !== u.team) return false;
          const oMoves = wants.has(o) && !blocked.has(o);
          const oEnd = oMoves ? wants.get(o) : o;
          if (oEnd.x !== target.x || oEnd.y !== target.y) return false;
          return !oMoves || units.indexOf(o) < units.indexOf(u);
        });
        if (clash) { blocked.add(u); changed = true; }
      }
    }

    const moved = new Set(), runners = [];
    for (const u of live) {
      if (wants.has(u) && !blocked.has(u)) {
        const t = wants.get(u);
        preparing.delete(u);
        if (!t.quiet) runners.push(u);
        events.push({ tick, type: "move", quiet: !!t.quiet, unit: u.id, from: { x: u.x, y: u.y }, to: { x: t.x, y: t.y } });
        u.facing = directionTo(u, t);
        u.x = t.x;
        u.y = t.y;
        step[u.id] += 1;
        moved.add(u);
      } else {
        events.push({ tick, type: blocked.has(u) ? "blocked" : "hold", unit: u.id, at: { x: u.x, y: u.y } });
      }
    }

    // De aanloop van een sluipstap telt als bewegen voor de duelkans.
    for (const u of preparing) moved.add(u);
    for (const u of live) {
      if (u.aim && !inDuel.has(u.id) && step[u.id] === u.path.length) u.facing = u.aim;
    }

    // Zicht bijwerken vóór de duels: ook een unit die zo sneuvelt heeft de vijand gezien.
    updateLastSeen(map, next);

    for (const team of ["T","CT"]) {
      if (!runners.length) break;
      const zones = footsteps(map, terrain, live, runners, team, cfg.range);
      for (const zone of zones) {
        events.push({ tick, type:"noise", team, zone });
        if (!next.heard[team].some(p => p.x === zone.x && p.y === zone.y)) next.heard[team].push(zone);
      }
    }

    // --- 2. Contact ---
    const pairs = [];
    for (const a of live) {
      if (a.team !== "T") continue;
      for (const b of live) {
        if (b.team !== "CT") continue;
        const pa = prev.get(a), pb = prev.get(b);
        const sameTile = a.x === b.x && a.y === b.y;
        const swapped = pa.x === b.x && pa.y === b.y && pb.x === a.x && pb.y === a.y;
        if (sameTile || swapped || canSee(map, a, b, weaponRange(a, cfg.range)) ||
            canSee(map, b, a, weaponRange(b, cfg.range))) {
          pairs.push({ a, b, dist: distance(a, b) });
        }
      }
    }
    pairs.sort((p, q) => p.dist - q.dist || p.a.id.localeCompare(q.a.id) || p.b.id.localeCompare(q.b.id));

    // --- 3. Duels ---
    const busy = new Set();
    const assisted = new Map();
    for (const { a, b, dist } of pairs) {
      if (!a.alive || !b.alive || assisted.get(a) === b || assisted.get(b) === a) continue;
      const factors = {};
      for (const [unit, enemy] of [[a, b], [b, a]]) {
        const ally = supporter(map, pairs, unit, enemy, busy, cfg.range);
        if (ally) {
          busy.add(ally);
          assisted.set(ally, enemy);
          preparing.delete(ally);
          step[ally.id] = ally.path.length;
          inDuel.add(ally.id);
        }
        factors[unit.id] = modifiers(map, unit, enemy, moved.has(unit), !!ally, cfg);
      }
      busy.add(a);
      busy.add(b);
      const angles = { [a.id]: attackAngle(a, b), [b.id]: attackAngle(b, a) };
      const weapons = {
        [a.id]: weaponBonus(a, moved.has(a), dist, cfg.range),
        [b.id]: weaponBonus(b, moved.has(b), dist, cfg.range),
      };
      const advantage = total(factors[a.id]) - total(factors[b.id]);
      const chanceA = duelChance(moved.has(a), moved.has(b), cfg.holdBonus, advantage / 100);
      for (const u of [a, b]) {
        factors[u.id].stilstand = moved.has(u) ? 0 : Math.round(cfg.holdBonus * 100);
      }
      const roll = rng();
      const [winner, loser] = roll < chanceA ? [a, b] : [b, a];
      loser.alive = false;
      // Het schot verraadt de schutter ook buiten de zichtkegel van de verliezer.
      next.lastSeen[loser.team][winner.id] = { x: winner.x, y: winner.y, round: next.round };
      for (const u of [a, b]) { preparing.delete(u); step[u.id] = u.path.length; inDuel.add(u.id); } // stoppen
      events.push({
        tick, type: "duel", a: a.id, b: b.id, chanceA, roll, dist, angles, weapons, factors,
        held: { [a.id]: !moved.has(a), [b.id]: !moved.has(b) },
        winner: winner.id, loser: loser.id,
      });
      events.push({ tick, type: "death", unit: loser.id, at: { x: loser.x, y: loser.y }, by: winner.id });
    }

    updateLastSeen(map, next); // na de duels: ghosts van gesneuvelde vijanden opruimen
    frames.push({ tick, positions: snapshot(units, step), events });

    // Na de plant moet CT ook na het laatste duel zijn route kunnen afmaken.
    if (!units.some(u => u.alive && u.team === "CT") ||
        (!next.bomb && !units.some(u => u.alive && u.team === "T"))) break;
  }

  // --- Bom: planten, defusen, ontploffen (aan het eind van de ronde) ---
  const endEvents = [];
  // Maar één T plant per ronde: alleen de eerste unit met een plant-actie telt.
  let plantSeen = false;
  for (const u of units) {
    if (u.action === "plant" && plantSeen) continue;
    if (u.action === "plant") {
      plantSeen = true;
      if (u.alive && !inDuel.has(u.id) && canPlant(map, next, u)) {
        const site = map.tiles[u.y][u.x].zone.slice(5);
        next.bomb = {
          x: u.x, y: u.y, site, planter: u.id, plantedRound: next.round,
          explodesAfterRound: next.round + cfg.bombRounds, defused: false, exploded: false,
        };
        endEvents.push({ type: "plant", unit: u.id, site, at: { x: u.x, y: u.y } });
      } else {
        endEvents.push({ type: "plant_failed", unit: u.id, reason: u.alive ? "duel" : "dood" });
      }
    }
  }
  for (const u of units) {
    if (u.action === "defuse" && next.bomb && !next.bomb.defused) {
      if (u.alive && !inDuel.has(u.id) && canDefuse(next, u)) {
        next.bomb.defused = true;
        next.bomb.defuser = u.id;
        endEvents.push({ type: "defuse", unit: u.id, site: next.bomb.site });
      } else {
        endEvents.push({ type: "defuse_failed", unit: u.id, reason: u.alive ? "duel" : "dood" });
      }
    }
  }
  if (next.bomb && !next.bomb.defused && next.round >= next.bomb.explodesAfterRound) {
    next.bomb.exploded = true;
    endEvents.push({ type: "explode", site: next.bomb.site, at: { x: next.bomb.x, y: next.bomb.y } });
  }
  frames[frames.length - 1].events.push(...endEvents.map((e) => ({ tick: frames.length - 1, ...e })));

  for (const u of next.units) { u.path = []; u.action = null; u.aim = null; u.smokeTarget = null; u.quiet = false; u.sprint = false; }
  const result = checkWinner(next);
  next.winner = result?.winner ?? null;
  next.winReason = result?.reason ?? null;
  return { state: next, frames };
}

/** Winkans voor A inclusief het verschil in wapen- en richtingsvoordeel. */
export function duelChance(aMoved, bMoved, holdBonus, advantage = 0) {
  const p = 0.5 + advantage + (aMoved ? 0 : holdBonus) - (bMoved ? 0 : holdBonus);
  return Math.min(0.9, Math.max(0.1, p));
}

/**
 * Aanroepen na het afspelen van een ronde.
 * @returns {{winner: "T"|"CT"|"draw", reason: string} | null}  null = spel loopt nog
 */
export function checkWinner(state) {
  const t = state.units.some((u) => u.alive && u.team === "T");
  const ct = state.units.some((u) => u.alive && u.team === "CT");
  const bomb = state.bomb;

  if (bomb?.defused) return { winner: "CT", reason: "defuse" };
  if (bomb?.exploded) return { winner: "T", reason: "bomb" };
  if (!ct) return { winner: "T", reason: "elimination" };       // ook als de bom ligt: niemand kan defusen
  if (!t && !bomb) return { winner: "CT", reason: "elimination" };
  // Alle T dood maar bom ligt → CT moet nog defusen, spel gaat door.
  if (!bomb && state.round >= state.config.roundLimit) {
    return state.config.bomb ? { winner: "CT", reason: "time" } : { winner: "draw", reason: "time" };
  }
  return null;
}

function snapshot(units, step) {
  return Object.fromEntries(units.map((u) => [u.id, { x: u.x, y: u.y, step: step[u.id], alive: u.alive, facing: u.facing }]));
}
