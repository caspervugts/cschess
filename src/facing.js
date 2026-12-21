export const directions = {
  N: { x: 0, y: -1, arrow: "↑", label: "Noord" },
  E: { x: 1, y: 0, arrow: "→", label: "Oost" },
  S: { x: 0, y: 1, arrow: "↓", label: "Zuid" },
  W: { x: -1, y: 0, arrow: "←", label: "West" },
};

export function directionTo(from, to) {
  const dx = to.x - from.x, dy = to.y - from.y;
  if (!dx && !dy) return from.facing;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? "E" : "W";
  return dy > 0 ? "S" : "N";
}

export function plannedFacing(unit) {
  if (unit.aim) return unit.aim;
  if (!unit.path.length) return unit.facing;
  return directionTo(unit.path.at(-2) ?? unit, unit.path.at(-1));
}

// De voor- en achtersector beslaan elk 90°. Diagonalen vallen op de flank.
export function attackAngle(attacker, target) {
  const dir = directions[target.facing];
  const dx = attacker.x - target.x, dy = attacker.y - target.y;
  if (!dir || (!dx && !dy)) return "front";
  const forward = dx * dir.x + dy * dir.y;
  const lateral = Math.abs(dx * dir.y - dy * dir.x);
  if (forward > lateral) return "front";
  return forward < -lateral ? "rug" : "flank";
}
