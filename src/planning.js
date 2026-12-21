// Planfase-logica: paden plannen. Puur: geen DOM/canvas.

import { isWalkable } from "./map.js";

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]]; // orthogonaal (beslissing: geen diagonaal in v0)

/** Eindpunt van het geplande pad (of de huidige positie als er geen pad is). */
export function pathEnd(unit) {
  return unit.path.length ? unit.path[unit.path.length - 1] : { x: unit.x, y: unit.y };
}

export function stepsLeft(unit, maxSteps) {
  return maxSteps - unit.path.reduce((sum,p) => sum + (p.quiet ? 2 : 1), 0);
}

/**
 * BFS vanaf het eind van het pad: alle tegels bereikbaar met de resterende stappen.
 * @returns {Map<string, {x,y,prev:string|null,dist:number}>} key "x,y"
 */
export function reachableTiles(map, unit, maxSteps) {
  const start = pathEnd(unit);
  const budget = Math.floor(stepsLeft(unit, maxSteps) / (unit.quiet ? 2 : 1));
  const startKey = key(start.x, start.y);
  const seen = new Map([[startKey, { x: start.x, y: start.y, prev: null, dist: 0 }]]);
  const queue = [startKey];

  while (queue.length) {
    const cur = seen.get(queue.shift());
    if (cur.dist >= budget) continue;
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx, ny = cur.y + dy, k = key(nx, ny);
      if (seen.has(k) || !isWalkable(map, nx, ny)) continue;
      seen.set(k, { x: nx, y: ny, prev: key(cur.x, cur.y), dist: cur.dist + 1 });
      queue.push(k);
    }
  }
  seen.delete(startKey);
  return seen;
}

/**
 * Verwerk een klik op tegel (x,y) voor de geselecteerde unit.
 * - klik op de unit zelf → pad wissen
 * - klik op een tegel die al in het pad zit → pad inkorten tot daar
 * - klik op een bereikbare tegel → kortste route eraan vastplakken
 * @returns {boolean} of het pad veranderd is
 */
export function clickTile(map, unit, x, y, maxSteps) {
  if (x === unit.x && y === unit.y) {
    const changed = unit.path.length > 0;
    unit.path = [];
    return changed;
  }

  const idx = unit.path.findIndex((p) => p.x === x && p.y === y);
  if (idx !== -1) {
    const changed = idx < unit.path.length - 1;
    unit.path = unit.path.slice(0, idx + 1);
    return changed;
  }

  const reach = reachableTiles(map, unit, maxSteps);
  let node = reach.get(key(x, y));
  if (!node) return false;

  const route = [];
  while (node) {
    route.unshift({ x: node.x, y: node.y, ...(unit.quiet ? { quiet: true } : {}) });
    node = reach.get(node.prev);
  }
  unit.path = [...unit.path, ...route];
  return true;
}

export function undoStep(unit) {
  if (!unit.path.length) return false;
  unit.path = unit.path.slice(0, -1);
  return true;
}

function key(x, y) {
  return `${x},${y}`;
}
