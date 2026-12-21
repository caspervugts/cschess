// Line of sight en zicht (fog of war). Puur: geen DOM/canvas.

import { directions } from "./facing.js";
import { weaponRange } from "./weapons.js";
import { isWall, inBounds } from "./map.js";

/** Euclidische afstand in tegels. */
export function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Tegels op de Bresenham-lijn van a naar b, exclusief begin en eind. */
function lineBetween(a, b) {
  const tiles = [];
  let x = a.x, y = a.y;
  const dx = Math.abs(b.x - a.x), dy = -Math.abs(b.y - a.y);
  const sx = a.x < b.x ? 1 : -1, sy = a.y < b.y ? 1 : -1;
  let err = dx + dy;
  while (true) {
    if (x === b.x && y === b.y) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
    if (x === b.x && y === b.y) break;
    tiles.push({ x, y });
  }
  return tiles;
}

function clearLine(map, a, b) {
  return lineBetween(a, b).every((t) => !isWall(map, t.x, t.y));
}

/**
 * Kan a tegel b zien? Symmetrisch: vrij als de lijn in minstens één richting vrij is
 * (Bresenham is niet altijd symmetrisch; zo ziet B A altijd als A B ziet).
 */
export function hasLOS(map, a, b) {
  if (map.smoke && (a.x !== b.x || a.y !== b.y)) {
    const obscured = p => map.smoke.has(`${p.x},${p.y}`);
    if (obscured(a) || obscured(b) || lineBetween(a,b).some(obscured) ||
        lineBetween(b,a).some(obscured)) return false;
  }
  return clearLine(map, a, b) || clearLine(map, b, a);
}

/** Ziet a b binnen bereik? */
export function canSee(map, a, b, range) {
  const dir = directions[a.facing];
  if (dir) {
    const dx = b.x - a.x, dy = b.y - a.y;
    if (dx * dir.x + dy * dir.y < Math.abs(dx * dir.y - dy * dir.x)) return false;
  }
  return distance(a, b) <= range && hasLOS(map, a, b);
}

/** Set van "x,y"-keys die deze positie kan zien (muren zelf ook, zodat je ze ziet liggen). */
export function visibleTiles(map, from, range) {
  const seen = new Set();
  const r = Math.floor(range);
  for (let y = from.y - r; y <= from.y + r; y++) {
    for (let x = from.x - r; x <= from.x + r; x++) {
      if (!inBounds(map, x, y)) continue;
      if (canSee(map, from, { x, y }, range)) seen.add(`${x},${y}`);
    }
  }
  return seen;
}

/** Wat een team samen ziet: vereniging van het zicht van alle levende units. */
export function teamVision(map, units, team, range) {
  const seen = new Set();
  for (const u of units) {
    if (!u.alive || u.team !== team) continue;
    for (const k of visibleTiles(map, u, weaponRange(u, range))) seen.add(k);
  }
  return seen;
}

/**
 * Werk de "laatst gezien"-posities (ghosts) bij voor beide teams.
 * - vijand zichtbaar → ghost op huidige positie
 * - ghost-tegel zichtbaar maar vijand staat er niet meer → ghost weg
 * - vijand dood → ghost weg
 */
export function updateLastSeen(map, state) {
  const range = state.config.range;
  for (const team of ["T", "CT"]) {
    const vision = teamVision(map, state.units, team, range);
    const memory = state.lastSeen[team];
    for (const enemy of state.units) {
      if (enemy.team === team) continue;
      if (!enemy.alive) { delete memory[enemy.id]; continue; }
      if (vision.has(`${enemy.x},${enemy.y}`)) {
        memory[enemy.id] = { x: enemy.x, y: enemy.y, round: state.round };
      } else if (memory[enemy.id] && vision.has(`${memory[enemy.id].x},${memory[enemy.id].y}`)) {
        delete memory[enemy.id];
      }
    }
  }
}
