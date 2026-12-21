// Het bereik is de afstand waarop een wapen een duel kan openen.
export const loadout = ["Rifle", "SMG", "Sniper"];

export function weaponRange(unit, base) {
  if (unit.weapon === "SMG") return Math.round(base * 4 / 6);
  if (unit.weapon === "Sniper") return Math.round(base * 10 / 6);
  return base;
}

export function weaponBonus(unit, moved, distance, base) {
  if (distance > weaponRange(unit, base)) return -.2;
  if (unit.weapon === "SMG" && moved) return .15;
  if (unit.weapon === "Sniper") return moved ? -.15 : .1;
  return 0;
}
