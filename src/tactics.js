import { SPRINT_PENALTY } from "./config.js";
import { directions, attackAngle } from "./facing.js";
import { canSee, distance } from "./los.js";
import { isWalkable } from "./map.js";
import { weaponRange, weaponBonus } from "./weapons.js";

export const COVER = 10;
export const SUPPORT = 15;

// Je staat aan het einde van een muur als naast je een muur staat
// en het vak schuin daarvoor weer open is. Een rechte gang telt niet.
export function holdsCorner(map, pos) {
  const d = directions[pos.facing];
  if (!d || !isWalkable(map, pos.x + d.x, pos.y + d.y)) return false;
  return [-1, 1].some(side => {
    const x = pos.x + side * d.y, y = pos.y - side * d.x;
    return map.tiles[y]?.[x]?.wall && isWalkable(map, x + d.x, y + d.y);
  });
}

// De eerste vrije schutter in de al gesorteerde contactlijst helpt mee.
// Geen hulp van een unit die bezig is met de bom of al heeft gevochten.
export function supporter(map, pairs, shooter, target, busy, range) {
  if (!canSee(map, shooter, target, weaponRange(shooter, range))) return null;
  for (const { a, b, dist } of pairs) {
    const ally = a === target ? b : b === target ? a : null;
    if (!ally || ally === shooter || !ally.alive || ally.action || busy.has(ally) || dist === 0) continue;
    if (canSee(map, ally, target, weaponRange(ally, range))) return ally;
  }
  return null;
}

// Dezelfde procentpunten voeden de berekening en het rondeverslag.
export function modifiers(map, unit, enemy, moved, supported, cfg) {
  const angle = attackAngle(unit, enemy);
  const dist = distance(unit, enemy);
  const weapon = weaponBonus(unit, moved, dist, cfg.range);
  const cover = dist > 1 && attackAngle(enemy, unit) === "front" && holdsCorner(map, unit);
  return {
    sprint: unit.sprint ? -SPRINT_PENALTY : 0,
    flank: angle === "flank" ? 10 : 0,
    rug: angle === "rug" ? 20 : 0,
    [dist > weaponRange(unit, cfg.range) ? "buiten bereik" : unit.weapon]: Math.round(weapon * 100),
    dekking: cover ? COVER : 0,
    steun: supported ? SUPPORT : 0,
  };
}

export function total(mods) {
  return Object.values(mods).reduce((sum, value) => sum + value, 0);
}
