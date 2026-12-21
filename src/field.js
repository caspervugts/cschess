import { isWalkable } from "./map.js";
import { hasLOS, distance, teamVision, updateLastSeen } from "./los.js";

// Rook verandert zicht, nooit de begaanbaarheid of de opgeslagen basiskaart.
export function smokeTiles(map, clouds) {
  const tiles = new Set();
  for (const c of clouds) {
    for (let y = c.y - 1; y <= c.y + 1; y++) {
      for (let x = c.x - 1; x <= c.x + 1; x++) {
        if (isWalkable(map,x,y) && hasLOS(map,c,{x,y})) tiles.add(`${x},${y}`);
      }
    }
  }
  return tiles;
}

export function field(map, clouds) {
  return clouds.length ? { ...map, smoke: smokeTiles(map, clouds) } : map;
}

export function canThrow(map, unit, pos) {
  return isWalkable(map,pos.x,pos.y) && distance(unit,pos) <= 5 && hasLOS(map,unit,pos);
}

// Eén signaal per zone en stap, zonder identiteit, aantal of exacte positie.
export function footsteps(map, terrain, live, runners, team, range) {
  const zones = new Map();
  const vision = teamVision(map, live, team, range);
  const listeners = live.filter(u => u.team === team);
  for (const u of runners) {
    if (u.team === team || vision.has(`${u.x},${u.y}`)) continue;
    const open = u.sprint ? 8 : 5, behindWall = u.sprint ? 5 : 3;
    if (!listeners.some(l => distance(l,u) <= (hasLOS(terrain,l,u) ? open : behindWall))) continue;
    const x = 4 * Math.floor(u.x / 4) + 1.5;
    const y = 4 * Math.floor(u.y / 4) + 1.5;
    zones.set(`${x},${y}`, {x,y});
  }
  return [...zones.values()];
}

export function relocate(map, state, id, pos) {
  const u = state.units.find(v => v.id === id && v.alive);
  if (!u || !isWalkable(map,pos.x,pos.y) ||
      state.units.some(v => v.alive && v.x === pos.x && v.y === pos.y)) return false;
  Object.assign(u, {x:pos.x, y:pos.y, sprint:false, path:[], action:null, aim:null, smokeTarget:null});
  state.lastSeen = {T:{}, CT:{}};
  state.heard = {T:[], CT:[]};
  updateLastSeen(field(map,state.clouds),state);
  return true;
}
