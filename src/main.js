// CS Chess – entrypoint.
// Plannen (hotseat) → ronde afspelen met animatie → duels → winnaar.

import { stepVision, visibleStep } from "./playback.js";
import { simpleMap } from "./maps/simple.js";
import { parseMap } from "./map.js";
import { defaultConfig, maxStepsFor } from "./config.js";
import {
  createGame, aliveUnits, unitAt, planningTeam, confirmPlan, finishHandover, nextRound,
} from "./state.js";
import { reachableTiles, clickTile, undoStep, stepsLeft } from "./planning.js";
import { resolveRound, canPlant, canDefuse } from "./rules.js";
import { teamVision, visibleTiles } from "./los.js";
import { rngForRound, createRng } from "./rng.js";
import { planBot, createBotMemory } from "./bot.js";
import { setupInput } from "./input.js";
import { setupDebug, renderDebug } from "./debug.js";
import {
  drawBoard, drawUnit, drawReachable, drawHover, drawSelection, drawPath,
  drawFog, drawGhost, drawCorpse, drawDuel, drawVision, drawBomb, drawExplosion, drawActionIcon,
} from "./render.js";

const TILE_SIZE = 32;
const TICK_MS = 450;     // duur van één tick in de animatie
const MOVE_PART = 0.75;  // deel van de tick dat units lopen; rest is korte pauze
const DUEL_MS = 1300;    // extra tijd voor een tick waarin geschoten wordt

const canvas = document.getElementById("board");
const ctx = canvas.getContext("2d");
const el = {
  status: document.getElementById("status"),
  phaseTitle: document.getElementById("phase-title"),
  unitList: document.getElementById("unit-list"),
  message: document.getElementById("message"),
  eventLog: document.getElementById("event-log"),
  undo: document.getElementById("btn-undo"),
  clear: document.getElementById("btn-clear"),
  confirm: document.getElementById("btn-confirm"),
  action: document.getElementById("btn-action"),
  nextRound: document.getElementById("btn-next-round"),
  restart: document.getElementById("btn-restart"),
  handover: document.getElementById("handover"),
  handoverTitle: document.getElementById("handover-title"),
  handoverText: document.getElementById("handover-text"),
  handoverBtn: document.getElementById("btn-handover"),
  modeSelect: document.getElementById("mode-select"),
};

const map = parseMap(simpleMap);
canvas.width = map.width * TILE_SIZE;
canvas.height = map.height * TILE_SIZE;

let state;
const ui = {
  selectedId: null, hover: null, log: [], lastResolve: null,
  mode: null,       // "T" | "CT" = jij speelt die kant tegen de bot; "hotseat" = 2 spelers; null = nog kiezen
  botMem: null,     // geheugen van de bot voor deze partij
};
let anim = null; // tijdens het afspelen: { before, frames, result, schedule, start, tick, replay }

// Debug: gewenste spelregels (gaan in vanaf de volgende ronde) en weergave-opties (direct).
const settings = structuredClone({ ...defaultConfig, seed: null });
const view = { speed: 1, fog: defaultConfig.fog, reveal: false, showVision: false };
const RULE_KEYS = ["range", "stepsPerRound", "holdBonus", "roundLimit", "bomb", "bombRounds"];

function newGame(seed = null) {
  state = createGame(map, { ...structuredClone(settings), seed });
  ui.log = [];
  ui.lastResolve = null;
  ui.botMem = createBotMemory();
  anim = null;
  console.log(`Nieuwe partij, seed ${state.seed}`);
}

// --- bot ---

function botTeam() {
  return ui.mode === "T" ? "CT" : ui.mode === "CT" ? "T" : null;
}

/**
 * Tegen de bot: sla overdrachtsschermen over, laat de bot plannen en start het afspelen
 * zodra beide kanten klaar zijn. Stopt zodra de mens aan de beurt is.
 */
function advanceWithBot() {
  const bot = botTeam();
  if (!bot) return;
  for (let guard = 0; guard < 6; guard++) {
    const team = planningTeam(state);
    if (state.phase === "handover") {
      finishHandover(state);
    } else if (team === bot) {
      const rng = createRng((state.seed ^ Math.imul(state.round, 0x2545f491) ^ 0xb07) >>> 0);
      planBot(state, map, bot, rng, ui.botMem);
      confirmPlan(state);
    } else if (team && !aliveUnits(state, team).length) {
      confirmPlan(state); // jouw units zijn dood (bom ligt nog): niets te plannen
    } else if (state.phase === "resolve") {
      return startResolve();
    } else {
      break;
    }
  }
  selectFirstUnit();
}

function settingsPending() {
  return RULE_KEYS.some((k) => JSON.stringify(settings[k]) !== JSON.stringify(state.config[k]));
}

// --- helpers ---

function currentTeam() {
  if (ui.mode === null) return null; // keuzescherm staat nog open
  return planningTeam(state);
}

function maxSteps() {
  return maxStepsFor(state.config, state.round);
}

function selectedUnit() {
  return state.units.find((u) => u.id === ui.selectedId && u.alive) ?? null;
}

function selectFirstUnit() {
  const team = currentTeam();
  ui.selectedId = team ? aliveUnits(state, team)[0]?.id ?? null : null;
}

function setMessage(text) {
  el.message.textContent = text;
}

const tag = (id) => `<span class="${id.startsWith("CT") ? "CT" : "T"}">${id}</span>`;

// --- acties ---

function onTileClick(x, y) {
  const team = currentTeam();
  if (!team || anim) return; // niet plannen tijdens een herhaling

  const clicked = unitAt(state, x, y);
  const sel = selectedUnit();

  if (clicked && clicked.team === team && clicked !== sel) {
    ui.selectedId = clicked.id;
    return update();
  }
  if (!sel) return;

  const changed = clickTile(map, sel, x, y, maxSteps());
  if (changed && sel.path.length) sel.action = null; // lopen = niet planten/defusen
  setMessage(changed || (x === sel.x && y === sel.y) ? "" : "Die tegel is niet bereikbaar.");
  update();
}

/** Plant/defuse aan- of uitzetten voor de geselecteerde unit. */
function onAction() {
  const sel = selectedUnit();
  if (!sel || !currentTeam() || anim) return;
  if (sel.action) sel.action = null;
  else if (canPlant(map, state, sel)) {
    // maar één T plant per ronde: plant-actie verhuist van een eventuele teamgenoot
    const other = aliveUnits(state, "T").find((u) => u !== sel && u.action === "plant");
    if (other) {
      other.action = null;
      setMessage(`Planten verplaatst van ${other.id} naar ${sel.id}.`);
    }
    sel.action = "plant";
    sel.path = [];
  }
  else if (canDefuse(state, sel)) { sel.action = "defuse"; sel.path = []; }
  update();
}

function onUndo() {
  const sel = selectedUnit();
  if (sel && currentTeam()) undoStep(sel);
  update();
}

function onClear() {
  const sel = selectedUnit();
  if (sel && currentTeam()) sel.path = [];
  update();
}

function onConfirm() {
  if (!currentTeam() || anim) return;
  confirmPlan(state);
  ui.selectedId = null;
  ui.hover = null;
  setMessage("");
  if (botTeam()) return advanceWithBot();
  update();
}

function onHandoverContinue() {
  finishHandover(state);
  if (state.phase === "resolve") return startResolve();
  selectFirstUnit();
  update();
}

function onNextRound() {
  state.config = structuredClone(settings); // debug-instellingen gaan nu in
  nextRound(state);
  setMessage("");
  if (botTeam()) advanceWithBot();
  update();
}

function onRestart() {
  newGame();
  setMessage("");
  ui.mode = null; // modus opnieuw kiezen
  update();
}

function onChooseMode(mode) {
  ui.mode = mode;
  selectFirstUnit();
  if (botTeam()) advanceWithBot();
  update();
}

function onHover(x, y) {
  ui.hover = x === null ? null : { x, y };
  draw();
}

function onDeselect() {
  ui.selectedId = null;
  update();
}

function onNewGame(seed) {
  newGame(seed);
  setMessage("");
  ui.mode = null;
  update();
}

function onReplay() {
  if (anim || !ui.lastResolve) return;
  playAnimation(ui.lastResolve.before, ui.lastResolve.result, true);
}

// --- afspelen ---

function startResolve() {
  const result = resolveRound(state, map, rngForRound(state.seed, state.round));
  ui.lastResolve = { before: state, result };
  logRound(result);
  playAnimation(state, result, false);
}

function playAnimation(before, result, replay) {
  const tickMs = TICK_MS / view.speed;
  const duelMs = DUEL_MS / view.speed;

  // Tijdschema: ticks met een duel duren langer.
  let t = 0;
  const viewer = botTeam() ? ui.mode : null;
  const contactsOnly = !viewer && view.fog && !view.reveal;
  const schedule = result.frames.slice(1).map((f, i) => {
    const vision = stepVision(map, before, result.frames[i].positions, f.positions, f.events, viewer);
    const hasDuel = f.events.some((e) => e.type === "duel");
    const moveMs = contactsOnly ? 0 : tickMs;
    const entry = { vision, start: t, duration: moveMs + (hasDuel ? duelMs : 0), hasDuel };
    t += entry.duration;
    return entry;
  });

  anim = {
    viewer, before, frames: result.frames, result, schedule, contactsOnly, tickMs, duelMs, replay,
    round: before.round, start: performance.now(), tick: 0,
  };
  update();
  drawResolveFrame(0, 0, 0);
  requestAnimationFrame(animate);
}

function logRound(result) {
  const lines = [];
  const why = (r) => (r === "duel" ? "onderbroken door een duel" : "gesneuveld");
  for (const f of result.frames.slice(1)) {
    for (const e of f.events) {
      if (e.type === "duel") {
        const pct = Math.round((e.winner === e.a ? e.chanceA : 1 - e.chanceA) * 100);
        const held = e.held[e.winner] && !e.held[e.loser] ? ", hield de hoek" : "";
        lines.push(`tick ${e.tick}: ${tag(e.winner)} schakelt ${tag(e.loser)} uit <small>(${pct}%${held})</small>`);
      } else if (e.type === "plant") {
        const b = result.state.bomb;
        lines.push(`💣 ${tag(e.unit)} plant de bom op <b>${e.site}</b> <small>(ontploft na ronde ${b.explodesAfterRound})</small>`);
      } else if (e.type === "plant_failed") {
        lines.push(`💣 planten door ${tag(e.unit)} mislukt <small>(${why(e.reason)})</small>`);
      } else if (e.type === "defuse") {
        lines.push(`✂ ${tag(e.unit)} defust de bom!`);
      } else if (e.type === "defuse_failed") {
        lines.push(`✂ defusen door ${tag(e.unit)} mislukt <small>(${why(e.reason)})</small>`);
      } else if (e.type === "explode") {
        lines.push(`💥 De bom op <b>${e.site}</b> ontploft!`);
      }
    }
  }
  ui.log.push({ round: state.round, lines });
}

function animate(now) {
  if (!anim) return;
  const elapsed = now - anim.start;
  const k = anim.schedule.findIndex((s) => elapsed < s.start + s.duration);

  if (k === -1) {
    if (anim.replay) {
      anim = null;
      return update();
    }
    if (anim.contactsOnly && !anim.schedule.some(s => s.hasDuel)) {
      setMessage("Geen contact deze ronde.");
    }
    state = anim.result.state;
    state.phase = state.winner ? "gameover" : "resolved";
    anim = null;
    return update();
  }

  if (k !== anim.tick) {
    anim.tick = k;
    renderPanel();
  }
  const s = anim.schedule[k];
  const local = elapsed - s.start;
  const moveDuration = anim.contactsOnly ? 0 : anim.tickMs * MOVE_PART;
  const moveT = moveDuration ? Math.min(1, local / moveDuration) : 1;
  const duelT = s.hasDuel ? Math.min(1, Math.max(0, (local - moveDuration) / anim.duelMs)) : 0;
  drawResolveFrame(k, easeInOut(moveT), duelT);
  requestAnimationFrame(animate);
}

function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
}

// --- tekenen ---

function drawResolveFrame(tick, t, duelT) {
  const from = anim.frames[tick].positions;
  const to = anim.frames[tick + 1].positions;
  const events = anim.frames[tick + 1].events;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawBoard(ctx, map, TILE_SIZE);

  const fog = view.fog && !view.reveal;
  const vision = anim.schedule[tick].vision;
  if (fog) drawFog(ctx, map, t === 1 ? vision.end : vision.start, TILE_SIZE);

  // al eerder gesneuveld
  for (const u of anim.before.units) {
    const p = from[u.id];
    if (!p) drawCorpse(ctx, u, u.x, u.y, TILE_SIZE);
    else if (!p.alive) drawCorpse(ctx, u, p.x, p.y, TILE_SIZE);
  }

  const live = aliveUnits(anim.before)
    .filter((u) => from[u.id].alive && (!fog || u.team === anim.viewer ||
      visibleStep(vision, from[u.id], to[u.id], t) !== null))
    .map((u) => {
      const a = from[u.id], b = to[u.id];
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t;
      const hop = a.x === b.x && a.y === b.y ? 0 : Math.sin(Math.PI * t);
      const tilt = hop * .18 * (b.x - a.x || (tick % 2 ? 1 : -1));
      return { unit: u, x, y, hop, tilt, dies: !b.alive, rest: { ...u, x, y, path: u.path.slice(b.step) } };
    });

  if (anim.before.bomb) drawBomb(ctx, anim.before.bomb, anim.before.round, TILE_SIZE);
  const showPlan = u => u.team === anim.viewer || view.reveal;
  for (const l of live) if (showPlan(l.unit)) drawPath(ctx, l.rest, TILE_SIZE, false);
  for (const l of live) {
    let fall = 0;
    if (l.dies && duelT > 0.35) {
      // sneuvelt deze tick: uitfaden, daarna kruisje
      const fade = Math.max(0, 1 - (duelT - 0.35) / 0.4);
      if (fade === 0) { drawCorpse(ctx, l.unit, l.x, l.y, TILE_SIZE); continue; }
      fall = 1 - fade;
      ctx.globalAlpha = fade;
    }
    drawUnit(ctx, l.unit, l.x, l.y, TILE_SIZE, l.hop, l.tilt, fall);
    if (l.unit.action && showPlan(l.unit)) drawActionIcon(ctx, l.unit.action, l.x, l.y, TILE_SIZE);
    ctx.globalAlpha = 1;
  }

  if (duelT > 0) {
    for (const e of events) {
      if (e.type === "duel") drawDuel(ctx, e, to[e.a], to[e.b], duelT, TILE_SIZE);
    }
  }
}

function draw() {
  if (anim) return; // de animatieloop tekent zelf
  const team = currentTeam();
  const sel = selectedUnit();
  const reach = sel && team ? reachableTiles(map, sel, maxSteps()) : new Map();
  const viewer = team ?? (botTeam() ? ui.mode : null);
  const fog = view.fog && !view.reveal && state.phase !== "gameover";
  const vision = !fog ? null : viewer
    ? teamVision(map, state.units, viewer, state.config.range)
    : new Set();
  const visible = (x, y) => !vision || vision.has(`${x},${y}`);

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawBoard(ctx, map, TILE_SIZE);
  if (vision) drawFog(ctx, map, vision, TILE_SIZE);
  if (reach.size) drawReachable(ctx, reach.values(), TILE_SIZE, team);

  // gesneuvelde units (iedereen zag ze vallen tijdens de resolve)
  for (const u of state.units) if (!u.alive) drawCorpse(ctx, u, u.x, u.y, TILE_SIZE);

  // ghosts: laatst geziene posities van vijanden die je nu niet ziet
  if (viewer && fog) {
    for (const [id, g] of Object.entries(state.lastSeen[viewer])) {
      const enemy = state.units.find((u) => u.id === id);
      if (enemy?.alive && !visible(enemy.x, enemy.y)) {
        drawGhost(ctx, enemy.team, id, g, state.round, TILE_SIZE);
      }
    }
  }

  // zicht van de geselecteerde unit (debug)
  if (view.showVision && sel) {
    const seen = [...visibleTiles(map, sel, state.config.range)].filter((k) => {
      const [x, y] = k.split(",").map(Number);
      return !map.tiles[y][x].wall;
    });
    drawVision(ctx, seen, sel, state.config.range, TILE_SIZE);
  }

  // de bom is voor beide teams bekend
  if (state.bomb) drawBomb(ctx, state.bomb, state.round, TILE_SIZE);

  // paden: tijdens planning alleen die van het eigen team (behalve in spiekmodus)
  for (const u of aliveUnits(state)) {
    if (u.team !== team && !view.reveal) continue;
    drawPath(ctx, u, TILE_SIZE, u === sel);
  }

  // units: eigen team altijd, vijanden alleen als je ze ziet
  for (const u of aliveUnits(state)) {
    if (u.team !== viewer && !visible(u.x, u.y)) continue;
    drawUnit(ctx, u, u.x, u.y, TILE_SIZE);
    if (u.action && (u.team === team || view.reveal)) drawActionIcon(ctx, u.action, u.x, u.y, TILE_SIZE);
  }
  if (state.bomb?.exploded) drawExplosion(ctx, state.bomb, TILE_SIZE);
  if (sel) drawSelection(ctx, sel, TILE_SIZE);

  if (ui.hover && team) {
    const { x, y } = ui.hover;
    const valid = reach.has(`${x},${y}`)
      || (sel && sel.path.some((p) => p.x === x && p.y === y))
      || unitAt(state, x, y)?.team === team;
    drawHover(ctx, x, y, TILE_SIZE, valid);
  }
}

// --- paneel ---

const WINNER_TEXT = { T: "T wint! 🏆", CT: "CT wint! 🏆", draw: "Gelijkspel" };
const REASON_TEXT = {
  elimination: () => "Alle tegenstanders uitgeschakeld.",
  bomb: () => `De bom op ${state.bomb.site} is ontploft.`,
  defuse: () => `${state.bomb.defuser} heeft de bom gedefused.`,
  time: () => state.config.bomb
    ? `Rondelimiet (${state.config.roundLimit}) bereikt zonder dat de bom geplant is.`
    : `Rondelimiet (${state.config.roundLimit}) bereikt.`,
};

function renderPanel() {
  const team = currentTeam();
  const phase = state.phase;
  el.phaseTitle.textContent =
    anim?.replay ? `Herhaling ronde ${anim.round}… tick ${anim.tick + 1}/${anim.frames.length - 1}`
    : team ? `Planfase – ${team}${botTeam() ? " (jij)" : ""} · max ${maxSteps()} stappen`
    : phase === "resolve" ? `Afspelen… tick ${(anim?.tick ?? 0) + 1}/${anim ? anim.frames.length - 1 : maxSteps()}`
    : phase === "resolved" ? `Ronde ${state.round} afgespeeld`
    : phase === "gameover" ? WINNER_TEXT[state.winner]
    : "";
  el.phaseTitle.className = team ? `team-${team}${view.reveal ? " reveal" : ""}`
    : phase === "gameover" ? `winner ${state.winner !== "draw" ? `team-${state.winner}` : ""}`
    : "";

  const alive = (t) => aliveUnits(state, t).length;
  const b = state.bomb;
  const bombText = !b ? ""
    : b.defused ? " · ✂ bom gedefused"
    : b.exploded ? " · 💥 bom ontploft"
    : ` · 💣 bom op ${b.site}, ontploft na ronde ${b.explodesAfterRound}`;
  el.status.textContent =
    `Map: ${map.name} · Ronde ${state.round}/${state.config.roundLimit} · T ${alive("T")} – ${alive("CT")} CT${bombText}`;

  if (phase === "gameover") setMessage(REASON_TEXT[state.winReason]?.() ?? "");

  // unit-lijst van het team dat plant
  el.unitList.innerHTML = "";
  for (const u of team ? aliveUnits(state, team) : []) {
    const li = document.createElement("li");
    li.className = u.id === ui.selectedId ? "selected" : "";
    const left = stepsLeft(u, maxSteps());
    const what = u.action === "plant" ? "💣 planten"
      : u.action === "defuse" ? "✂ defusen"
      : u.path.length ? `${u.path.length}/${maxSteps()} stappen${left === 0 ? " ✓" : ""}`
      : "stilstaan";
    li.innerHTML = `<span>${u.id}</span><span class="steps">${what}</span>`;
    li.addEventListener("click", () => { ui.selectedId = u.id; update(); });
    el.unitList.appendChild(li);
  }

  const sel = selectedUnit();
  el.undo.hidden = el.clear.hidden = el.confirm.hidden = !team;
  el.undo.disabled = el.clear.disabled = !sel?.path.length;

  // plant/defuse-knop alleen als de geselecteerde unit het kan
  const can = sel && team && !anim && (sel.action || canPlant(map, state, sel) || canDefuse(state, sel));
  el.action.hidden = !can;
  if (can) {
    const kind = sel.action ?? (canPlant(map, state, sel) ? "plant" : "defuse");
    el.action.textContent = sel.action
      ? (kind === "plant" ? "✕ Niet planten" : "✕ Niet defusen")
      : (kind === "plant" ? "💣 Plant bom" : "✂ Defuse");
    el.action.classList.toggle("active", !!sel.action);
  }
  el.nextRound.hidden = phase !== "resolved";
  el.restart.hidden = phase !== "gameover";

  renderLog();
}

function renderLog() {
  // Tijdens het afspelen nog niet verklappen wat er gaat gebeuren.
  const entries = anim && !anim.replay ? ui.log.slice(0, -1) : ui.log;
  el.eventLog.innerHTML = entries.slice().reverse().map((r) =>
    `<li class="round">Ronde ${r.round}</li>` +
    (r.lines.length ? r.lines.map((l) => `<li>${l}</li>`).join("") : "<li><small>geen contact</small></li>"),
  ).join("");
}

const HANDOVER_TEXT = {
  plan_T: {
    team: "T",
    title: "Beurt voor T",
    text: "Nieuwe ronde. Geef de muis aan de T-speler. CT: niet meekijken!",
    button: "Ik ben T – start planning",
  },
  plan_CT: {
    team: "CT",
    title: "Beurt voor CT",
    text: "T heeft gepland. Geef de muis aan de CT-speler. T: niet meekijken!",
    button: "Ik ben CT – start planning",
  },
  resolve: {
    team: null,
    title: "Beide plannen staan",
    text: "Bekijk samen de duels. De routes blijven geheim.",
    button: "Afspelen ▶",
  },
};

function renderOverlay() {
  el.modeSelect.hidden = ui.mode !== null;
  const show = state.phase === "handover" && ui.mode !== null;
  el.handover.hidden = !show;
  if (!show) return;
  let t = HANDOVER_TEXT[state.handoverTo];
  if (state.handoverTo === "resolve" && (!view.fog || view.reveal)) {
    t = { ...t, text: "Let op, door de debug-instellingen zijn alle bewegingen zichtbaar." };
  }
  if (state.handoverTo === "plan_CT" && !aliveUnits(state, "T").length) {
    t = { ...t, text: "Alle T zijn uitgeschakeld, maar de bom ligt nog. CT: defuse hem op tijd!" };
  }
  el.handoverTitle.textContent = t.title;
  el.handoverTitle.className = t.team ? `team-${t.team}` : "";
  el.handoverText.textContent = t.text;
  el.handoverBtn.textContent = t.button;
}

function update() {
  renderPanel();
  renderOverlay();
  renderDebug({
    seed: state.seed,
    pending: settingsPending(),
    nextRound: state.round + 1,
    canReplay: !!ui.lastResolve && !anim && state.phase !== "handover",
  });
  draw();
}

// --- start ---

setupInput(canvas, TILE_SIZE, { onTileClick, onHover, onUndo, onClear, onConfirm, onDeselect, onAction });
el.action.addEventListener("click", onAction);
el.handoverBtn.addEventListener("click", onHandoverContinue);
el.nextRound.addEventListener("click", onNextRound);
el.restart.addEventListener("click", onRestart);
for (const b of el.modeSelect.querySelectorAll("[data-mode]")) {
  b.addEventListener("click", () => onChooseMode(b.dataset.mode));
}
setupDebug(settings, view, { onChange: update, onNewGame, onReplay });
newGame();
update(); // toont eerst het keuzescherm

// Debug-toegang vanuit de browserconsole, bijv. cschess.state.units
window.cschess = { get state() { return state; }, map, update };
