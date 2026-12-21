import { teamVision } from "./los.js";

// Zicht aan beide kanten van een stap. Op het contactmoment kijken ook
// de units mee die in het daaropvolgende duel sneuvelen.
export function stepVision(map, before, from, to, events, team) {
  const start = new Set(), end = new Set();
  if (team) {
    const units = before.units.filter(u => u.alive).map(u => ({ ...u, ...from[u.id] }));
    const moved = units.map(u => ({ ...u, x: to[u.id].x, y: to[u.id].y }));
    return {
      start: teamVision(map, units, team, before.config.range),
      end: teamVision(map, moved, team, before.config.range),
    };
  }
  // Op een gedeeld scherm zijn alleen de contacttegels openbaar.
  for (const e of events) {
    if (e.type !== "duel") continue;
    for (const id of [e.a, e.b]) end.add(`${to[id].x},${to[id].y}`);
  }
  return { start, end };
}

// Alleen interpoleren als beide tegels bekend zijn. Anders zou de
// looprichting alsnog de verborgen vertrek- of bestemmingstegel verraden.
export function visibleStep(vision, a, b, t) {
  const start = vision.start.has(`${a.x},${a.y}`);
  const end = vision.end.has(`${b.x},${b.y}`);
  if (start && end) return t;
  if (t === 1 && end) return 1;
  if (t === 0 && start) return 0;
  return null;
}
