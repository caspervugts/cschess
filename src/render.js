// Canvas-rendering. Leest alleen data, verandert niets aan de game-state.

const COLORS = {
  floor: "#d9cfbd",
  wall: "#3a3f47",
  spawn_T: "#e8b56a",
  spawn_CT: "#8fb3e0",
  site_A: "#d7c39a",
  site_B: "#d7c39a",
  grid: "rgba(0, 0, 0, 0.12)",
  siteLabel: "rgba(120, 60, 30, 0.35)",
};

export function drawBoard(ctx, map, tileSize) {
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const tile = map.tiles[y][x];
      ctx.fillStyle = tile.wall ? COLORS.wall : (COLORS[tile.zone] ?? COLORS.floor);
      ctx.fillRect(x * tileSize, y * tileSize, tileSize, tileSize);
    }
  }

  drawGrid(ctx, map, tileSize);
  drawSiteLabels(ctx, map, tileSize);
}

function drawGrid(ctx, map, tileSize) {
  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (map.tiles[y][x].wall) continue;
      ctx.rect(x * tileSize + 0.5, y * tileSize + 0.5, tileSize - 1, tileSize - 1);
    }
  }
  ctx.stroke();
}

const TEAM_COLORS = {
  T:  { fill: "#e0892b", stroke: "#7a4210", text: "#ffffff" },
  CT: { fill: "#3f78c9", stroke: "#1b3a66", text: "#ffffff" },
};

export function drawUnits(ctx, units, tileSize) {
  for (const unit of units) {
    if (!unit.alive) continue;
    drawUnit(ctx, unit, unit.x, unit.y, tileSize);
  }
}

// x/y zijn tegel-coördinaten en mogen fractioneel zijn (voor animatie later).
export function drawUnit(ctx, unit, x, y, tileSize) {
  const c = TEAM_COLORS[unit.team];
  const cx = (x + 0.5) * tileSize;
  const cy = (y + 0.5) * tileSize;
  const r = tileSize * 0.38;

  // schaduw voor wat "bordstuk"-gevoel
  ctx.fillStyle = "rgba(0, 0, 0, 0.25)";
  ctx.beginPath();
  ctx.ellipse(cx + 2, cy + 3, r, r * 0.9, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = c.fill;
  ctx.strokeStyle = c.stroke;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = c.text;
  ctx.font = `bold ${Math.round(tileSize * 0.34)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(unit.id.replace(/^CT|^T/, ""), cx, cy + 1);
}

// --- Planfase-overlays ---

/**
 * Tegels die de geselecteerde unit nog kan bereiken: gekleurde vulling in teamkleur
 * plus een duidelijke rand om het hele gebied.
 */
export function drawReachable(ctx, tiles, tileSize, team) {
  const list = [...tiles];
  const set = new Set(list.map((t) => `${t.x},${t.y}`));
  const c = TEAM_COLORS[team] ?? TEAM_COLORS.T;

  ctx.fillStyle = c.fill;
  ctx.globalAlpha = 0.28;
  for (const t of list) ctx.fillRect(t.x * tileSize, t.y * tileSize, tileSize, tileSize);
  ctx.globalAlpha = 1;

  // rand: alleen randen waar de buurtegel níet bereikbaar is
  ctx.strokeStyle = c.stroke;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (const t of list) {
    const x0 = t.x * tileSize, y0 = t.y * tileSize, x1 = x0 + tileSize, y1 = y0 + tileSize;
    if (!set.has(`${t.x},${t.y - 1}`)) { ctx.moveTo(x0, y0); ctx.lineTo(x1, y0); }
    if (!set.has(`${t.x},${t.y + 1}`)) { ctx.moveTo(x0, y1); ctx.lineTo(x1, y1); }
    if (!set.has(`${t.x - 1},${t.y}`)) { ctx.moveTo(x0, y0); ctx.lineTo(x0, y1); }
    if (!set.has(`${t.x + 1},${t.y}`)) { ctx.moveTo(x1, y0); ctx.lineTo(x1, y1); }
  }
  ctx.stroke();
}

export function drawHover(ctx, x, y, tileSize, valid) {
  ctx.strokeStyle = valid ? "rgba(20, 20, 20, 0.8)" : "rgba(200, 40, 40, 0.6)";
  ctx.lineWidth = 2;
  ctx.strokeRect(x * tileSize + 1, y * tileSize + 1, tileSize - 2, tileSize - 2);
}

export function drawSelection(ctx, unit, tileSize) {
  const cx = (unit.x + 0.5) * tileSize;
  const cy = (unit.y + 0.5) * tileSize;
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 3;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.arc(cx, cy, tileSize * 0.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
}

/** Gepland pad: stippellijn met genummerde stappen. */
export function drawPath(ctx, unit, tileSize, active) {
  if (!unit.path.length) return;
  const c = TEAM_COLORS[unit.team];
  const center = (p) => [(p.x + 0.5) * tileSize, (p.y + 0.5) * tileSize];

  ctx.strokeStyle = c.stroke;
  ctx.globalAlpha = active ? 0.95 : 0.55;
  ctx.lineWidth = active ? 3 : 2;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(...center(unit));
  for (const p of unit.path) ctx.lineTo(...center(p));
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.font = `bold ${Math.round(tileSize * 0.3)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  unit.path.forEach((p, i) => {
    const [cx, cy] = center(p);
    ctx.fillStyle = c.fill;
    ctx.beginPath();
    ctx.arc(cx, cy, tileSize * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = c.text;
    ctx.fillText(String(i + 1), cx, cy + 1);
  });
  ctx.globalAlpha = 1;
}

// Grote letter A/B midden in elke bombsite.
function drawSiteLabels(ctx, map, tileSize) {
  const sites = {};
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const zone = map.tiles[y][x].zone;
      if (!zone || !zone.startsWith("site_")) continue;
      (sites[zone] ??= []).push({ x, y });
    }
  }

  ctx.fillStyle = COLORS.siteLabel;
  ctx.font = `bold ${tileSize * 2.5}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const [zone, cells] of Object.entries(sites)) {
    const cx = cells.reduce((s, c) => s + c.x, 0) / cells.length;
    const cy = cells.reduce((s, c) => s + c.y, 0) / cells.length;
    ctx.fillText(zone.slice(5), (cx + 0.5) * tileSize, (cy + 0.5) * tileSize);
  }
}

// --- Fog of war ---

/**
 * Fog op vloertegels die het team niet ziet: grijze waas met diagonale arcering.
 * Muren krijgen geen fog (de map is bekend), zodat fog nooit op een muur lijkt.
 */
export function drawFog(ctx, map, vision, tileSize) {
  ctx.save();
  ctx.beginPath();
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (map.tiles[y][x].wall || vision.has(`${x},${y}`)) continue;
      ctx.rect(x * tileSize, y * tileSize, tileSize, tileSize);
    }
  }
  ctx.fillStyle = "rgba(70, 78, 92, 0.55)";
  ctx.fill();
  ctx.clip();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  const size = Math.max(map.width, map.height) * tileSize;
  for (let d = -size; d < size; d += 6) {
    ctx.moveTo(d, 0);
    ctx.lineTo(d + size, size);
  }
  ctx.stroke();
  ctx.restore();
}

/** Laatst geziene positie van een vijand: gestippelde, halfdoorzichtige schijf met "?". */
export function drawGhost(ctx, team, id, ghost, currentRound, tileSize) {
  const c = TEAM_COLORS[team];
  const cx = (ghost.x + 0.5) * tileSize;
  const cy = (ghost.y + 0.5) * tileSize;
  const r = tileSize * 0.38;
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = c.fill;
  ctx.lineWidth = 2;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = c.fill;
  ctx.font = `bold ${Math.round(tileSize * 0.3)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`${id.replace(/^CT|^T/, "")}?`, cx, cy + 1);
  const ago = currentRound - ghost.round;
  if (ago > 0) {
    ctx.font = `${Math.round(tileSize * 0.24)}px system-ui, sans-serif`;
    ctx.fillText(`-${ago}r`, cx, cy + r + 6);
  }
  ctx.globalAlpha = 1;
}

/** Gesneuvelde unit: grijs kruis. */
export function drawCorpse(ctx, unit, x, y, tileSize) {
  const c = TEAM_COLORS[unit.team];
  const cx = (x + 0.5) * tileSize;
  const cy = (y + 0.5) * tileSize;
  const s = tileSize * 0.22;
  ctx.strokeStyle = c.stroke;
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - s, cy - s); ctx.lineTo(cx + s, cy + s);
  ctx.moveTo(cx + s, cy - s); ctx.lineTo(cx - s, cy + s);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

// --- Duels ---

/**
 * Schotlijn tussen twee duellisten + label met winkansen.
 * @param t 0..1 voortgang van de duel-animatie
 */
export function drawDuel(ctx, duel, posA, posB, t, tileSize) {
  const ax = (posA.x + 0.5) * tileSize, ay = (posA.y + 0.5) * tileSize;
  const bx = (posB.x + 0.5) * tileSize, by = (posB.y + 0.5) * tileSize;
  const winnerIsA = duel.winner === duel.a;

  // schotlijn: flitst in het begin, dooft daarna uit
  const flash = t < 0.35 ? 1 : Math.max(0, 1 - (t - 0.35) / 0.65);
  ctx.strokeStyle = `rgba(255, 60, 40, ${0.3 + 0.7 * flash})`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.stroke();

  // label in het midden
  const pA = Math.round(duel.chanceA * 100);
  const text = `${duel.a} ${pA}% · ${100 - pA}% ${duel.b}`;
  ctx.font = `bold ${Math.round(tileSize * 0.36)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const mx = (ax + bx) / 2, my = (ay + by) / 2 - tileSize * 0.6;
  const w = ctx.measureText(text).width + 14, h = tileSize * 0.62;
  ctx.fillStyle = "rgba(20, 22, 26, 0.88)";
  ctx.fillRect(mx - w / 2, my - h / 2, w, h);
  ctx.fillStyle = "#fff";
  ctx.fillText(text, mx, my + 1);

  // winnaar-markering na de flits
  if (t > 0.35) {
    const wx = winnerIsA ? ax : bx, wy = winnerIsA ? ay : by;
    ctx.strokeStyle = "#ffe066";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(wx, wy, tileSize * 0.5, 0, Math.PI * 2);
    ctx.stroke();
  }
}

// --- Debug ---

/** Zicht van één unit: lichte gele tint op zichtbare tegels + gestippelde cirkel voor het bereik. */
export function drawVision(ctx, tiles, unit, range, tileSize) {
  ctx.fillStyle = "rgba(255, 230, 90, 0.22)";
  for (const k of tiles) {
    const [x, y] = k.split(",").map(Number);
    ctx.fillRect(x * tileSize, y * tileSize, tileSize, tileSize);
  }
  ctx.strokeStyle = "rgba(200, 160, 20, 0.9)";
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.arc((unit.x + 0.5) * tileSize, (unit.y + 0.5) * tileSize, range * tileSize, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
}

// --- Bom ---

/** Geplante bom: rode schijf met 💣 en het aantal rondes dat CT nog heeft. */
export function drawBomb(ctx, bomb, currentRound, tileSize) {
  const cx = (bomb.x + 0.5) * tileSize, cy = (bomb.y + 0.5) * tileSize;
  ctx.fillStyle = bomb.defused ? "rgba(60, 140, 80, 0.85)" : "rgba(200, 50, 30, 0.85)";
  ctx.beginPath();
  ctx.arc(cx, cy, tileSize * 0.46, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = `${Math.round(tileSize * 0.5)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(bomb.defused ? "✂" : "💣", cx, cy + 1);
  if (!bomb.defused && !bomb.exploded) {
    const left = bomb.explodesAfterRound - currentRound + 1;
    ctx.fillStyle = "#fff";
    ctx.strokeStyle = "rgba(0,0,0,0.7)";
    ctx.lineWidth = 3;
    ctx.font = `bold ${Math.round(tileSize * 0.36)}px system-ui, sans-serif`;
    ctx.strokeText(String(left), cx + tileSize * 0.38, cy - tileSize * 0.32);
    ctx.fillText(String(left), cx + tileSize * 0.38, cy - tileSize * 0.32);
  }
}

/** Ontploffing: grote oranje gloed rond de bom. */
export function drawExplosion(ctx, bomb, tileSize) {
  const cx = (bomb.x + 0.5) * tileSize, cy = (bomb.y + 0.5) * tileSize;
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, tileSize * 4);
  g.addColorStop(0, "rgba(255, 230, 120, 0.95)");
  g.addColorStop(0.4, "rgba(255, 120, 30, 0.7)");
  g.addColorStop(1, "rgba(200, 40, 10, 0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, tileSize * 4, 0, Math.PI * 2);
  ctx.fill();
}

/** Klein icoon boven een unit die gaat planten (💣) of defusen (✂). */
export function drawActionIcon(ctx, action, x, y, tileSize) {
  const cx = (x + 0.5) * tileSize + tileSize * 0.32, cy = (y + 0.5) * tileSize - tileSize * 0.32;
  ctx.fillStyle = "rgba(20, 22, 26, 0.85)";
  ctx.beginPath();
  ctx.arc(cx, cy, tileSize * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = `${Math.round(tileSize * 0.28)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(action === "plant" ? "💣" : "✂", cx, cy + 1);
}
