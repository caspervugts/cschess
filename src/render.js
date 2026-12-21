// Canvas-rendering. Leest alleen data, verandert niets aan de game-state.

import { directions } from "./facing.js";

export function drawFacing(ctx, pos, facing, size, selected = false) {
  const dir = directions[facing];
  ctx.save();
  ctx.translate((pos.x + .5) * size, (pos.y + .5) * size);
  ctx.rotate(Math.atan2(dir.y, dir.x));
  ctx.scale(size / 32, size / 32);
  ctx.lineWidth = 2;
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#132238";
  ctx.fillStyle = selected ? "#ffed53" : "#fff8db";
  const tip = new Path2D("M12 -6 L21 0 L12 6 Z");
  ctx.stroke(tip);
  ctx.fill(tip);
  ctx.restore();
}

const COLORS = {
  floor: "#ffe2af",
  wall: "#34485a",
  spawn_T: "#ffb36b",
  spawn_CT: "#86d3f8",
  site_A: "#ffc573",
  site_B: "#ffc573",
  grid: "rgba(0, 0, 0, 0.12)",
  siteLabel: "rgba(169, 57, 22, 0.75)",
};

// De kaart verandert niet tijdens een partij. Bewaar de statische laag voor de animatie.
const boards = new WeakMap();
export function drawBoard(ctx, map, tileSize) {
  let board = boards.get(map);
  if (!board || board.width !== map.width * tileSize) {
    board = document.createElement("canvas");
    board.width = map.width * tileSize;
    board.height = map.height * tileSize;
    paintBoard(board.getContext("2d"), map, tileSize);
    boards.set(map, board);
  }
  ctx.drawImage(board, 0, 0);
}

function paintBoard(ctx, map, size) {
  const harbor = map.theme === "harbor", garden = map.theme === "garden";
  const floor = harbor ? "#c8d8d9" : garden ? "#f5d6ad" : COLORS.floor;
  const wall = harbor ? "#285464" : garden ? "#395448" : COLORS.wall;
  map.tiles.forEach((row, y) => row.forEach((tile, x) => {
    ctx.save();
    ctx.translate(x * size, y * size);
    ctx.scale(size / 32, size / 32);
    const rect = (color, ...bounds) => {
      ctx.fillStyle = color;
      ctx.fillRect(...bounds);
    };
    const north = map.tiles[y - 1]?.[x]?.wall;
    const south = map.tiles[y + 1]?.[x]?.wall;
    const west = row[x - 1]?.wall;
    const east = row[x + 1]?.wall;
    const variation = (x * 47 + y * 31 + x * y) % 7;
    if (!tile.wall) {
      rect(COLORS[tile.zone] ?? floor, 0, 0, 32, 32);
      if (variation < 3) rect("#a35c2910", 0, 0, 32, 32);
      if (north) rect("#42233345", 0, 0, 32, 6);
      if (!tile.zone && variation === 1) {
        rect("#67412226",21,23,4,2);
        rect("#67412226",17,26,2,1);
      }
      if (harbor && (west || east) && !tile.zone) {
        rect("#fff7cd",west ? 5 : 25,8,2,16);
      }
      if (west) rect("#42233329", 0, 0, 4, 32);
    } else if (!north && !south && !west && !east) {
      // Vrijstaand dekkingsblok op de site.
      rect("#392634", 0, 0, 32, 32);
      rect("#c06a39", 2, 2, 28, 24);
      rect("#733e30", 5, 5, 22, 18);
      ctx.strokeStyle = "#ffb15e";
      ctx.lineWidth = 4;
      ctx.stroke(new Path2D("M4 4L28 24M4 24L28 4"));
    } else {
      rect(wall, 0, 0, 32, 32);
      if (variation === 1) rect("#ffffff09", 0, 0, 32, 32);
      if (!north) rect("#69808a", 0, 0, 32, 3);
      if (!west) rect("#566b78", 0, 0, 3, 32);
      if (!east) rect("#223045", 29, 0, 3, 32);
      if (!south) {
        rect("#16263a", 0, 20, 32, 12);
        rect("#617682", 0, 21, 32, 2);
        rect(garden ? "#725342" : harbor ? "#193b50" : "#374253", 1, 24, 30, 5);
        if (!harbor) {
          rect("#ffffff35",2,24,28,1);
          rect("#151d2877",variation%2 ? 10 : 24,25,2,5);
        }
      }
      if (!variation) rect("#213449", 9, 12, 12, 3);
      if (north && south && west && east && variation <= 1) {
        if (garden) {
          ctx.translate(16,16);
          for (let i=0; i<9; i++) {
            ctx.rotate(2.4);
            ctx.fillStyle = i%2 ? "#68965b" : "#487248";
            ctx.fill(new Path2D("M0 0Q-7 -10 1 -18Q7 -6 0 0"));
          }
        } else {
          rect("#14293e",3,5,26,23);
          rect(harbor ? "#bd6041" : "#647988",4,4,24,21);
          for(let j=7;j<27;j+=5) rect("#0d20384d",j,6,2,17);
          rect("#f9e1b5",5,6,7,3);
        }
      }
      if (!south && east && west && harbor) {
        for(let i=0;i<32;i+=8) rect("#f3be47",i,24,4,4);
      }
    }
    ctx.restore();
  }));
  drawGrid(ctx, map, size);
  drawSiteLabels(ctx, map, size);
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
  T:  { fill: "#fa702a", stroke: "#7a4210", text: "#ffffff" },
  CT: { fill: "#258edd", stroke: "#1b3a66", text: "#ffffff" },
};

export function drawUnits(ctx, units, tileSize) {
  for (const unit of units) {
    if (!unit.alive) continue;
    drawUnit(ctx, unit, unit.x, unit.y, tileSize);
  }
}

// De voet blijft op de tegel terwijl het papieren stuk beweegt.
export function drawUnit(ctx, unit, x, y, tileSize, hop = 0, tilt = 0, fall = 0, look = 0) {
  const c = TEAM_COLORS[unit.team];
  ctx.save();
  ctx.translate((x + .5) * tileSize, (y + .5) * tileSize);
  ctx.scale(tileSize / 32, tileSize / 32);
  ctx.fillStyle = "#14223877";
  ctx.beginPath();
  ctx.ellipse(1, 11, 14 - hop * 3, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#142238";
  for (const side of [-1,1]) ctx.fillRect(side*6-4,9-hop*4,8,5);
  ctx.translate(0, 11 - hop * 6);
  ctx.rotate(tilt + fall * 1.45);
  ctx.scale(1, 1 - .65 * Math.abs(fall));
  ctx.translate(0, -11);
  const piece = (path, fill, stroke = "#152134", width = 2) => {
    const shape = new Path2D(path);
    ctx.lineJoin = "round";
    ctx.lineWidth = width;
    ctx.strokeStyle = stroke;
    ctx.fillStyle = fill;
    ctx.stroke(shape);
    ctx.fill();
  };
  const outline = "M-10 11L-8 0Q-16 -16 0 -16Q16 -16 9 0L11 11Z";
  piece(outline, c.fill, "#fff6dc", 5);
  piece(outline, c.fill);
  ctx.save();
  ctx.translate(look * 2, 0);
  if (unit.team === "CT") {
    piece("M-12 -9 Q-11 -18 0 -18 Q11 -18 12 -9Z", "#489eee");
    piece("M-3 -17H3V-11H-3Z", "#b2edff", "#172e46", 1);
  } else {
    piece("M-11 -9L-10 -14Q0 -17 11 -14L12 -10Z", "#ff9141");
    piece("M-9 -12L-16 -15L-14 -10L-17 -6L-8 -9Z", "#ff7235", "#172e46", 1);
  }
  ctx.scale(1 - Math.abs(look) * .17, 1);
  piece("M-10 -9L10 -9L9 -3L-9 -3Z", "#152134");
  if (unit.team === "CT") {
    piece("M-9 -8H9L7 -4H2L0 -6L-2 -4H-7Z", "#aff5ff", "#152134", 1);
  } else {
    piece("M-12 -12L-14 -6L-8 -10Z", c.fill);
    ctx.fillStyle = "#fff";
    ctx.fillRect(-6,-8,4,3);
    ctx.fillRect(2,-8,4,3);
  }
  ctx.restore();
  ctx.fillStyle = "#fff";
  ctx.fillStyle="#192839";
  const length = unit.weapon === "SMG" ? 9 : unit.weapon === "Sniper" ? 20 : 14;
  ctx.fillRect(10,9-length,3,length);
  if (unit.weapon === "Sniper") ctx.fillRect(13,-6,2,6);
  ctx.fillStyle = "#fff";
  ctx.font = "1000 13px system-ui";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const number = unit.id.slice(-1);
  ctx.strokeText(number, 0, 5);
  ctx.fillText(number, 0, 5);
  ctx.restore();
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

  ctx.save();
  ctx.fillStyle = c.fill;
  ctx.globalAlpha = .17;
  for (const t of list) ctx.fillRect(t.x * tileSize, t.y * tileSize, tileSize, tileSize);
  ctx.globalAlpha = 1;

  // rand: alleen randen waar de buurtegel níet bereikbaar is
  ctx.beginPath();
  for (const t of list) {
    const x0 = t.x * tileSize, y0 = t.y * tileSize, x1 = x0 + tileSize, y1 = y0 + tileSize;
    if (!set.has(`${t.x},${t.y - 1}`)) { ctx.moveTo(x0, y0); ctx.lineTo(x1, y0); }
    if (!set.has(`${t.x},${t.y + 1}`)) { ctx.moveTo(x0, y1); ctx.lineTo(x1, y1); }
    if (!set.has(`${t.x - 1},${t.y}`)) { ctx.moveTo(x0, y0); ctx.lineTo(x0, y1); }
    if (!set.has(`${t.x + 1},${t.y}`)) { ctx.moveTo(x1, y0); ctx.lineTo(x1, y1); }
  }
  ctx.strokeStyle = "#13253a";
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = "#fff9e6";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

// Een eigen vorm voor mogelijke stappen, ook boven zicht en andermans pad.
export function drawSteps(ctx, tiles, size) {
  ctx.save();
  ctx.beginPath();
  const r = size * .145;
  for (const {x, y} of tiles) {
    const cx = (x + .5) * size, cy = (y + .5) * size;
    ctx.moveTo(cx + r, cy);
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
  }
  ctx.fillStyle = "#fffdf1";
  ctx.strokeStyle = "#102238";
  ctx.lineWidth = 2.5;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawHover(ctx, x, y, tileSize, valid) {
  ctx.save();
  ctx.strokeStyle = valid ? "#102238" : "#c33939";
  ctx.lineWidth = valid ? 5 : 2;
  const box = [x * tileSize + 3, y * tileSize + 3, tileSize - 6, tileSize - 6];
  ctx.strokeRect(...box);
  if (valid) {
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2;
    ctx.strokeRect(...box);
  }
  ctx.restore();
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
export function drawPath(ctx, unit, tileSize, active, muted = false, previewFrom = Infinity) {
  if (!unit.path.length) return;
  const c = TEAM_COLORS[unit.team];
  const center = (p) => [(p.x + 0.5) * tileSize, (p.y + 0.5) * tileSize];

  ctx.save();
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#102238";
  ctx.globalAlpha = active ? 1 : muted ? .42 : .65;
  ctx.lineWidth = active ? 6 : 3;
  if (!active) ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(...center(unit));
  for (const p of unit.path) ctx.lineTo(...center(p));
  ctx.stroke();
  ctx.setLineDash([]);
  if (active) {
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#fff9e6";
    ctx.stroke();
  }

  ctx.font = `900 ${Math.round(tileSize * .38)}px system-ui`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (!muted) unit.path.forEach((p, i) => {
    const [cx, cy] = center(p);
    const preview = i >= previewFrom;
    ctx.fillStyle = preview ? "#fff9e6" : active ? "#102238" : c.fill;
    ctx.beginPath();
    ctx.arc(cx, cy, tileSize * (active ? .31 : .23), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = preview ? "#102238" : "#fff9e6";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = preview ? "#102238" : "#fff";
    ctx.fillText(String(i + 1), cx, cy + 1);
    if (p.quiet) {
      ctx.fillStyle = "#15223c";
      ctx.fillRect(cx-8,cy+8,16,5);
      ctx.fillStyle = "#83ffe3";
      ctx.fillRect(cx-6,cy+9,12,3);
    }
  });
  ctx.restore();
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
  ctx.fillStyle = "rgba(53, 67, 92, 0.43)";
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
