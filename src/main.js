import { setupPeer } from "./peer.js";
import { applyPlan, planFor } from "./pvp.js";
// CS Chess – entrypoint.
// Plannen (hotseat) → ronde afspelen met animatie → duels → winnaar.

import { fireTimes, duelScene, beginCloseup, finishCloseup } from "./duel.js";
import { stepVision, visibleStep } from "./playback.js";
import { arenas } from "./maps/arenas.js";
import { canThrow, field, relocate } from "./field.js";
import { clearBoard } from "./projection.js";
import { drawSmoke, drawNoise, drawTargets } from "./effects.js";
import { enableSound, sound } from "./sound.js";
import { parseMap } from "./map.js";
import { defaultConfig, moveBudget, sprintLimit, SPRINT_PENALTY } from "./config.js";
import {
  createGame, aliveUnits, unitAt, planningTeam, confirmPlan, finishHandover, nextRound,
} from "./state.js";
import { holdsCorner, total, COVER, SUPPORT } from "./tactics.js";
import { weaponRange } from "./weapons.js";
import { directions, plannedFacing } from "./facing.js";
import { pathEnd, reachableTiles, clickTile, undoStep, stepsLeft } from "./planning.js";
import { resolveRound, canPlant, canDefuse } from "./rules.js";
import { teamVision, visibleTiles } from "./los.js";
import { rngForRound, createRng } from "./rng.js";
import { planBot, createBotMemory } from "./bot.js";
import { setupInput } from "./input.js";
import { setupDebug, renderDebug } from "./debug.js";
import {
  drawFacing, drawBoard, drawUnit, drawSteps, drawReachable, drawHover, drawSelection, drawPath,
  drawFog, drawGhost, drawCorpse, drawVision, drawBomb, drawExplosion, drawActionIcon,
} from "./render.js";

const TILE_SIZE = 32;
const TICK_MS = 450;     // duur van één tick in de animatie
const MOVE_PART = 0.75;  // deel van de tick dat units lopen; rest is korte pauze
const DUEL_MS = 1950;    // afspeelduur per duel bij normale snelheid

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
  previewVision: document.getElementById("preview-vision"),
  modeSelect: document.getElementById("mode-select"),
};

const $ = id => document.getElementById(id);
arenas.forEach((a,i) => $("arena").add(new Option(a.name, i)));
let map = parseMap(arenas[0]);
let audible = true;
const sandbox = () => ui.mode === "sandbox";
let baseline = null;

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

function newGame(seed = null, config = settings) {
  state = createGame(map, { ...structuredClone(config), seed });
  Object.assign(ui, {selectedId:null, hover:null, throwing:false, dragging:false, drag:null});
  ui.log = [];
  ui.lastResolve = null;
  ui.botMem = createBotMemory();
  anim = null;
  console.log(`Nieuwe partij, seed ${state.seed}`);
}

// Online spelen beide kanten tegelijk. Een snellere speler kan al klaar zijn
// voor de volgende ronde terwijl de ander nog naar de animatie kijkt.
let online = null;
$("pvp").addEventListener("click", () => enableSound(audible));
const peer = setupPeer({
  start(team, {arena, seed}) {
    if (!Number.isInteger(arena) || !arenas[arena] || !Number.isInteger(seed)) throw Error();
    online = {team, ready:0, sent:0, previousView:{...view}, error:null};
    Object.assign(view, {fog:true, reveal:false, showVision:false, speed:1});
    $("arena").value = arena;
    map = parseMap(arenas[arena]);
    newGame(seed, defaultConfig);
    ui.mode = "online";
    setMessage("");
    beginOnlineRound();
  },
  receive(msg) {
    if (!online || online.error) throw Error();
    if (msg.type === "ready") {
      const expected = state.round + (["resolve","resolved"].includes(state.phase) ? 1 : 0);
      if (msg.round !== expected || online.ready >= expected) throw Error();
      online.ready = expected;
      sendIfReady();
      update();
      return;
    }
    if (msg.type !== "plan" || state.phase !== "waiting" ||
        msg.round !== state.round || online.sent !== state.round) throw Error();
    applyPlan(state,map,online.team === "T" ? "CT" : "T",msg.plan);
    state.phase = "resolve";
    startResolve();
  },
  lost(message) {
    if (!online) return;
    online.error = message;
    ui.selectedId = null;
    update();
  }
});

function beginOnlineRound() {
  state.phase = "plan_" + online.team;
  state.handoverTo = null;
  selectFirstUnit();
  if (!ui.selectedId) return lockPlan();
  update();
}

function lockPlan() {
  state.phase = "waiting";
  ui.selectedId = null;
  setMessage("");
  if (!peer.send({type:"ready",round:state.round})) return;
  sendIfReady();
  update();
}

function sendIfReady() {
  if (state.phase !== "waiting" || online.ready !== state.round || online.sent === state.round) return;
  online.sent = state.round;
  peer.send({type:"plan",round:state.round,plan:planFor(state,online.team)});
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
  if (ui.mode === null || online?.error) return null; // keuzescherm staat nog open
  return planningTeam(state);
}

function maxSteps(unit = selectedUnit()) {
  return moveBudget(state, unit);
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

  if (ui.dragging || !map.tiles[y]?.[x]) return;
  const clicked = unitAt(state, x, y);
  const sel = selectedUnit();
  if (ui.throwing && sel) {
    if (!canThrow(map,sel,{x,y})) return setMessage("Kies een paars vak binnen werpbereik.");
    sel.sprint = false;
    sel.smokeTarget = {x,y};
    sel.path = [];
    sel.action = null;
    ui.throwing = false;
    setMessage("Rook gepland. Klik op Rook om te annuleren.");
    return update();
  }

  if (clicked && clicked.team === team && clicked !== sel) {
    ui.selectedId = clicked.id;
    setMessage("");
    return update();
  }
  if (!sel) return;

  const changed = clickTile(map, sel, x, y, maxSteps());
  if (changed && sel.path.length) { sel.action = null; sel.smokeTarget = null; } // lopen = niet planten/defusen
  setMessage(changed || (x === sel.x && y === sel.y) ? "" : "Die tegel is niet bereikbaar.");
  update();
}

/** Plant/defuse aan- of uitzetten voor de geselecteerde unit. */
function onAction() {
  const sel = selectedUnit();
  if (!sel || !currentTeam() || anim) return;
  ui.throwing = false;
  sel.smokeTarget = null;
  if (sel.action || canDefuse(state,sel)) sel.sprint = false;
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
  if (anim) return;
  if (ui.throwing) { ui.throwing = false; setMessage(""); }
  else if (sel && currentTeam()) {
    if (sel.smokeTarget) { sel.smokeTarget = null; setMessage(""); }
    else undoStep(sel);
  }
  update();
}

function onClear() {
  const sel = selectedUnit();
  if (anim) return;
  ui.throwing = false;
  if (sel && currentTeam()) { sel.path = []; sel.smokeTarget = null; setMessage(""); }
  update();
}

function onConfirm() {
  if (!currentTeam() || anim) return;
  if (ui.throwing || ui.dragging) return;
  if (sandbox() && state.phase === "plan_T") {
    baseline = structuredClone(state);
    for (const u of baseline.units) Object.assign(u, {path:[], aim:null, action:null, smokeTarget:null, quiet:false, sprint:false});
  }
  if (online) return lockPlan();
  confirmPlan(state);
  ui.selectedId = null;
  ui.hover = null;
  setMessage("");
  if (sandbox()) return onHandoverContinue();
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
  if (online) {
    if (online.error || state.phase !== "resolved" || anim) return;
    nextRound(state);
    setMessage("");
    return beginOnlineRound();
  }
  state.config = structuredClone(settings); // debug-instellingen gaan nu in
  nextRound(state);
  if (sandbox()) { finishHandover(state); selectFirstUnit(); }
  setMessage("");
  if (botTeam()) advanceWithBot();
  update();
}

function setInfo(open) {
  $("info-toggle").setAttribute("aria-expanded",String(open));
  document.querySelector("main").classList.toggle("show-info",open);
  $("info-toggle").textContent = open ? "Terug" : "Info";
  $("panel").scrollTop = open ? $("extras").offsetTop - $("panel").offsetTop : 0;
}
$("info-toggle").onclick = () => setInfo($("info-toggle").getAttribute("aria-expanded") !== "true");

function onRestart() {
  setInfo(false);
  if (online) {
    peer.close();
    Object.assign(view, online.previousView);
    online = null;
  }
  newGame();
  setMessage("");
  ui.mode = null; // modus opnieuw kiezen
  update();
}

function onChooseMode(mode) {
  map = parseMap(arenas[Number($("arena").value)]);
  newGame(state.seed);
  ui.mode = mode;
  enableSound(audible);
  ui.dragging = sandbox();
  baseline = sandbox() ? structuredClone(state) : null;
  selectFirstUnit();
  if (botTeam()) advanceWithBot();
  update();
}

function onHover(x, y) {
  ui.hover = x === null ? null : { x, y };
  draw();
}

function onDeselect() {
  ui.throwing = false;
  setMessage("");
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
  setInfo(false);
  const tickMs = TICK_MS / view.speed;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const duelMs = (reduced ? 1150 : DUEL_MS) / view.speed;

  // Tijdschema: ticks met een duel duren langer.
  let t = 0;
  const viewer = online?.team ?? (botTeam() ? ui.mode : null);
  const terrain = field(map,result.state.clouds);
  const contactsOnly = !sandbox() && !viewer && view.fog && !view.reveal;
  const schedule = result.frames.slice(1).map((f, i) => {
    const vision = stepVision(terrain, before, result.frames[i].positions, f.positions, f.events, viewer);
    const duels = f.events.filter(e => e.type === "duel");
    const moveMs = contactsOnly ? 0 : tickMs;
    const entry = { vision, start: t, duration: moveMs + duels.length * duelMs, duels };
    t += entry.duration;
    return entry;
  });

  anim = {
    played: new Set(), reduced, viewer, before, frames: result.frames, result, schedule, contactsOnly, tickMs, duelMs, replay,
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
        const chance = Math.round(e.chanceA * 100);
        const explain = (id, pct) => {
          const factors = Object.entries(e.factors[id])
            .filter(([, value]) => value)
            .map(([name, value]) => `${name} ${value > 0 ? "+" : ""}${value}`);
          return `<div>${tag(id)} <b>${pct}%</b> · ${factors.join(", ") || "geen bonus"}</div>`;
        };
        const diff = total(e.factors[e.a]) - total(e.factors[e.b]);
        const limit = Math.abs(diff) > 40 ? " · begrensd op 10–90%" : "";
        lines.push(`Stap ${e.tick} · ${tag(e.winner)} schakelt ${tag(e.loser)} uit
          <small class="odds">${explain(e.a, chance)}${explain(e.b, 100 - chance)}
          Basis 50% per kant + verschil in punten${limit}</small>`);
      } else if (e.type === "smoke") {
        lines.push(`Rook actief t/m ronde ${state.round + 1}.`);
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
    for (const e of anim.frames.at(-1).events) {
      if (["plant","defuse","explode"].includes(e.type)) sound(e.type);
    }
    if (anim.replay) {
      anim = null;
      return update();
    }
    if (anim.contactsOnly && !anim.schedule.some(s => s.duels.length)) {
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
  const duelT = s.duels.length ? Math.max(0, (local - moveDuration) / anim.duelMs) : 0;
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
  const scene = duelT > 0 ? duelScene(anim.schedule[tick].duels, duelT, to,
    map.width, map.height, anim.reduced) : null;

  clearBoard(ctx);
  if (scene) beginCloseup(ctx, scene, TILE_SIZE);
  drawBoard(ctx, map, TILE_SIZE);

  const fog = !sandbox() && view.fog && !view.reveal;
  const vision = anim.schedule[tick].vision;
  if (fog) drawFog(ctx, map, t === 1 ? vision.end : vision.start, TILE_SIZE);

  const events = anim.frames[tick+1].events;
  const playOnce = (key, kind) => {
    const id = tick + ":" + key;
    if (anim.played.has(id)) return;
    anim.played.add(id);
    sound(kind);
  };
  if (events.some(e => e.type === "smoke")) playOnce("smoke","smoke");
  if (anim.before.bomb && tick % 2 === 0) playOnce("bomb","bomb");
  drawSmoke(ctx,map,anim.result.state.clouds,TILE_SIZE,anim.reduced ? 0 : (tick+t)*.4);
  if (!anim.contactsOnly && t > .4 && events.some(e => e.type === "move" && !e.quiet &&
      (sandbox() || anim.before.units.find(u => u.id === e.unit).team === anim.viewer))) playOnce("step","step");
  for (const e of events) {
    if (e.type !== "noise" || e.team !== anim.viewer) continue;
    if (t > .4) playOnce("enemy","near");
    if (!scene) drawNoise(ctx,e.zone,TILE_SIZE,anim.reduced ? 0 : t);
  }
  if (scene) {
    for (const actor of scene.actors) {
      const u = anim.before.units.find(unit => unit.id === actor.id);
      for (const at of fireTimes(u, scene.event.winner === u.id)) {
        if (scene.t >= at) playOnce(scene.index + ":" + u.id + ":" + at, u.weapon);
      }
    }
    if (scene.t >= .56) playOnce("impact" + scene.index,"impact");
  }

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
      const hop = anim.reduced || (a.x === b.x && a.y === b.y) ? 0 : Math.sin(Math.PI * t);
      const tilt = hop * .18 * (b.x - a.x || (tick % 2 ? 1 : -1));
      return { unit: u, x, y, hop, tilt, rest: { ...u, x, y, path: u.path.slice(b.step) } };
    });

  if (anim.before.bomb) drawBomb(ctx, anim.before.bomb, anim.before.round, TILE_SIZE);
  const showPlan = u => sandbox() || u.team === anim.viewer || view.reveal;
  for (const l of live) if (showPlan(l.unit)) drawPath(ctx, l.rest, TILE_SIZE, false);
  for (const l of live) {
    if (scene?.fallen.has(l.unit.id)) {
      drawCorpse(ctx, l.unit, l.x, l.y, TILE_SIZE);
      continue;
    }
    if (scene?.actors.some(actor => actor.id === l.unit.id)) continue;
    drawUnit(ctx, l.unit, l.x, l.y, TILE_SIZE, l.hop, l.tilt);
    drawFacing(ctx, l, (t === 1 ? to : from)[l.unit.id].facing, TILE_SIZE);
    if (l.unit.action && showPlan(l.unit)) drawActionIcon(ctx, l.unit.action, l.x, l.y, TILE_SIZE);
  }
  if (scene) finishCloseup(ctx, scene, anim.before.units, TILE_SIZE);
}

function draw() {
  if (anim) return; // de animatieloop tekent zelf
  const team = currentTeam();
  const sel = selectedUnit();
  const terrain = field(map,state.clouds);
  const reach = sel && team && !ui.throwing && !ui.dragging ? reachableTiles(map, sel, maxSteps()) : new Map();
  const viewer = team ?? online?.team ?? (botTeam() ? ui.mode : null);
  const fog = !sandbox() && view.fog && !view.reveal && state.phase !== "gameover";
  const vision = !fog ? null : viewer
    ? teamVision(terrain, state.units, viewer, state.config.range)
    : new Set();
  const visible = (x, y) => !vision || vision.has(`${x},${y}`);

  clearBoard(ctx);
  drawBoard(ctx, map, TILE_SIZE);
  if (vision) drawFog(ctx, map, vision, TILE_SIZE);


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

  drawSmoke(ctx,map,state.clouds,TILE_SIZE);
  const plans = team && !ui.dragging ? aliveUnits(state,team).map(u => u.smokeTarget).filter(Boolean) : [];
  if (team && !ui.dragging) {
    if (ui.throwing && sel) {
      drawTargets(ctx,map,sel,TILE_SIZE);
      if (ui.hover && canThrow(map,sel,ui.hover)) plans.push(ui.hover);
    }
    drawSmoke(ctx,map,plans,TILE_SIZE,0,true);
  }
  // Het voorbeeld gebruikt alleen terrein. Het onthult geen nieuwe vijanden.
  if (team && sel && !ui.throwing && !ui.dragging && el.previewVision.checked) {
    const end = { ...pathEnd(sel), facing: plannedFacing(sel) };
    const forecast = field(map, [...state.clouds, ...plans]);
    const cone = visibleTiles(forecast, end, weaponRange(sel, state.config.range));
    const allies = aliveUnits(state, team).filter(u => u !== sel && !u.action).map(u => {
      const pos = { ...pathEnd(u), facing: plannedFacing(u) };
      return { pos, seen: visibleTiles(forecast, pos, weaponRange(u, state.config.range)) };
    });
    ctx.save();
    ctx.lineWidth = 1.5;
    for (const key of cone) {
      const [x, y] = key.split(",").map(Number);
      if (map.tiles[y][x].wall) continue;
      const overlap = allies.some(({ pos, seen }) =>
        seen.has(key) && (pos.x !== x || pos.y !== y) && (end.x !== x || end.y !== y));
      ctx.fillStyle = overlap ? "rgba(255,215,52,.56)" : "rgba(36,235,181,.28)";

      ctx.fillRect(x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
      ctx.fillStyle = overlap ? "#94610a" : "#00725e";
      ctx.fillRect(x * TILE_SIZE + 3, y * TILE_SIZE + 3, TILE_SIZE - 6, 3);
    }
    ctx.restore();
  }

  // zicht van de geselecteerde unit (debug)
  if (view.showVision && sel) {
    const seen = [...visibleTiles(terrain, sel, weaponRange(sel, state.config.range))].filter((k) => {
      const [x, y] = k.split(",").map(Number);
      return !map.tiles[y][x].wall;
    });
    drawVision(ctx, seen, sel, weaponRange(sel, state.config.range), TILE_SIZE);
  }

  if (reach.size) drawReachable(ctx, reach.values(), TILE_SIZE, team);

  // de bom is voor beide teams bekend
  if (state.bomb) drawBomb(ctx, state.bomb, bombRound(), TILE_SIZE);

  // paden: tijdens planning alleen die van het eigen team (behalve in spiekmodus)
  for (const u of aliveUnits(state)) {
    if (u.team !== team && !view.reveal && !sandbox()) continue;
    if (u !== sel) drawPath(ctx, u, TILE_SIZE, false, !!sel);
  }

  if (sel && team) {
    const steps = new Map(reach);
    // Deze klikken selecteren een unit of korten het pad in.
    for (const p of [...aliveUnits(state, team), ...sel.path]) steps.delete(`${p.x},${p.y}`);
    const preview = { ...sel, path: [...sel.path] };
    if (ui.hover && steps.has(`${ui.hover.x},${ui.hover.y}`)) {
      clickTile(map, preview, ui.hover.x, ui.hover.y, maxSteps());
    }
    drawSteps(ctx, steps.values(), TILE_SIZE);
    drawPath(ctx, preview, TILE_SIZE, true, false, sel.path.length);
  }

  // units: eigen team altijd, vijanden alleen als je ze ziet
  for (const u of aliveUnits(state)) {
    if (ui.drag?.unit === u || (u.team !== viewer && !visible(u.x, u.y))) continue;
    drawUnit(ctx, u, u.x, u.y, TILE_SIZE);
    if (u.action && (u.team === team || view.reveal)) drawActionIcon(ctx, u.action, u.x, u.y, TILE_SIZE);
  }
  if (state.bomb?.exploded) drawExplosion(ctx, state.bomb, TILE_SIZE);
  if (sel && !ui.dragging) drawSelection(ctx, sel, TILE_SIZE);
  for (const u of aliveUnits(state)) {
    if (ui.drag?.unit === u) continue;
    if (u.team === team) drawFacing(ctx, pathEnd(u), plannedFacing(u), TILE_SIZE, u === sel);
    else if (u.team === viewer || visible(u.x, u.y)) drawFacing(ctx, u, u.facing, TILE_SIZE);
  }

  if (ui.drag?.pos && map.tiles[ui.drag.pos.y]?.[ui.drag.pos.x]) {
    drawUnit(ctx, ui.drag.unit, ui.drag.pos.x, ui.drag.pos.y, TILE_SIZE);
  }
  if (ui.hover && team && !ui.dragging && !ui.throwing) {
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

// Tussen rondes is de zojuist afgespeelde beurt al verbruikt.
function bombRound() {
  return state.round + (state.phase === "resolved" ? 1 : 0);
}

function renderPanel() {
  const team = currentTeam();
  const phase = state.phase;
  $("debug").hidden = !!online;
  $("peer-state").hidden = !online;
  if (online) {
    const ready = online.ready === state.round && team;
    $("peer-state").textContent = online.error ?? ("Online · Jij speelt " + online.team +
      (ready ? " · Tegenstander klaar" : ""));
  }
  el.phaseTitle.textContent =
    phase === "waiting" ? "Wachten op tegenstander…" :
    anim?.replay ? `Herhaling ronde ${anim.round}… tick ${anim.tick + 1}/${anim.frames.length - 1}`
    : team ? `Planfase – ${team}${botTeam() ? " (jij)" : ""} · ${maxSteps()} punten`
    : phase === "resolve" ? `Afspelen… tick ${(anim?.tick ?? 0) + 1}/${anim ? anim.frames.length - 1 : maxSteps()}`
    : phase === "resolved" ? `Ronde ${state.round} afgespeeld`
    : phase === "gameover" ? WINNER_TEXT[state.winner]
    : "";
  el.phaseTitle.className = team ? `team-${team}${view.reveal ? " reveal" : ""}`
    : phase === "gameover" ? `winner ${state.winner !== "draw" ? `team-${state.winner}` : ""}`
    : "";

  const alive = (t) => aliveUnits(state, t).length;
  const b = state.bomb;
  const remaining = b ? b.explodesAfterRound - bombRound() + 1 : 0;
  const countdown = remaining === 1 ? "laatste ronde" : `${remaining} rondes`;
  const bombText = !b ? ""
    : b.defused ? " · ✂ bom gedefused"
    : b.exploded ? " · 💥 bom ontploft"
    : ` · 💣 bom op ${b.site} · ${countdown} om te defusen`;
  el.status.textContent =
    `Map: ${map.name} · Ronde ${state.round}/${state.config.roundLimit} · T ${alive("T")} – ${alive("CT")} CT${bombText}`;

  $("round-status").textContent = `Ronde ${state.round}/${state.config.roundLimit}`;
  $("alive-status").textContent = `T ${alive("T")} – ${alive("CT")} CT`;
  $("bomb-status").textContent = !b ? "" : b.defused ? "Ontmanteld" : b.exploded ? "Ontploft"
    : `💣 ${b.site} · ${countdown}`;

  $("cloud-status").hidden = !state.clouds.length;
  $("cloud-status").textContent = state.clouds.map(c => `Rook t/m ronde ${c.until}`).join(" · ");
  if (phase === "gameover") setMessage(REASON_TEXT[state.winReason]?.() ?? "");

  // unit-lijst van het team dat plant
  el.unitList.innerHTML = "";
  for (const u of team ? aliveUnits(state, team) : []) {
    const li = document.createElement("li");
    li.className = u.id === ui.selectedId ? "selected" : "";
    const budget = maxSteps(u);
    const left = stepsLeft(u, budget);
    const what = u.action === "plant" ? "💣 planten"
      : u.action === "defuse" ? "✂ defusen"
      : u.smokeTarget ? "Rook"
      : u.path.length ? `${u.sprint ? "⚡ " : ""}${budget-left}/${budget} pt${left === 0 ? " ✓" : ""}`
      : "stilstaan";
    li.setAttribute("role", "button");
    li.setAttribute("aria-pressed", String(u.id === ui.selectedId));
    li.tabIndex = 0;
    li.onkeydown = event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        event.stopPropagation();
        li.click();
        el.unitList.querySelector(".selected")?.focus({preventScroll:true});
      }
    };
    li.innerHTML = `<span>${u.id} · ${u.weapon}<small>Bereik ${weaponRange(u, state.config.range)} · ${directions[plannedFacing(u)].arrow}</small></span><span class="steps">${what}</span>`;
    li.addEventListener("click", () => { ui.throwing = false; setMessage(""); ui.selectedId = u.id; update(); });
    el.unitList.appendChild(li);
  }

  const sel = selectedUnit();
  const facingPanel = document.getElementById("facing");
  $("lab").hidden = !sandbox();
  $("drag-mode").disabled = !!anim || !team;
  $("drag-mode").setAttribute("aria-pressed",ui.dragging);
  $("drag-mode").textContent = ui.dragging ? "Plannen" : "Verslepen";
  $("restore").disabled = !!anim;
  $("lab-tip").textContent = ui.dragging ? "Sleep beide teams naar vrije vakjes. Kies daarna Plannen." : "Plan T en CT. Herstel zet de beginopstelling terug.";
  canvas.classList.toggle("dragging",ui.dragging);
  facingPanel.hidden = !team || !sel || !!anim || ui.dragging;
  if (!facingPanel.hidden) {
    const left = state.grenades[team] - aliveUnits(state,team).filter(u => u.smokeTarget).length;
    $("smoke").disabled = !sel.smokeTarget && left <= 0;
    $("smoke").textContent = sel.smokeTarget || ui.throwing ? "× Rook" : "Rook · " + left;
    $("smoke").setAttribute("aria-pressed",!!sel.smokeTarget || ui.throwing);
    const limit = sprintLimit(state,sel);
    $("sprint").hidden = !limit;
    $("sprint").textContent = "Sprint " + limit;
    $("sprint").setAttribute("aria-pressed",sel.sprint);
    $("sprint-info").hidden = !sel.sprint;
    $("sprint-info").textContent = `Sprint · luider · −${SPRINT_PENALTY} procentpunt in duels`;
    $("run").setAttribute("aria-pressed",!sel.quiet && !sel.sprint);
    $("sneak").setAttribute("aria-pressed",sel.quiet);
    const dir = directions[plannedFacing(sel)];
    const covered = holdsCorner(map, { ...pathEnd(sel), facing: plannedFacing(sel) });
    document.getElementById("cover-hint").textContent = covered
      ? `Hoekdekking vooraan +${COVER} bij afstand > 1` : "Geen hoekdekking";
    document.getElementById("support-hint").textContent = `Geel · mogelijke steun +${SUPPORT}`;
    document.getElementById("aim-label").textContent = `Kijkrichting ${sel.id} · ${dir.label} ${dir.arrow}`;
    for (const btn of facingPanel.querySelectorAll("[data-aim]")) {
      btn.setAttribute("aria-pressed", String(btn.dataset.aim === (sel.aim ?? "")));
    }
  }
  el.undo.hidden = el.clear.hidden = el.confirm.hidden = !team || ui.dragging || !!anim;
  el.confirm.disabled = ui.throwing;
  el.confirm.textContent = sandbox() && team === "T" ? "Plan CT →" : "Klaar ✓";
  el.undo.disabled = el.clear.disabled = !sel?.path.length && !sel?.smokeTarget && !ui.throwing;

  // plant/defuse-knop alleen als de geselecteerde unit het kan
  const can = sel && team && !ui.dragging && !anim && (sel.action || canPlant(map, state, sel) || canDefuse(state, sel));
  el.action.hidden = !can;
  if (can) {
    const kind = sel.action ?? (canPlant(map, state, sel) ? "plant" : "defuse");
    el.action.textContent = sel.action
      ? (kind === "plant" ? "✕ Niet planten" : "✕ Niet defusen")
      : (kind === "plant" ? "💣 Plant bom" : "✂ Defuse");
    el.action.classList.toggle("active", !!sel.action);
  }
  el.nextRound.hidden = !!anim || phase !== "resolved" || !!online?.error;
  el.restart.hidden = !online?.error && (!!anim || phase !== "gameover");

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

$("audio").onclick = () => {
  audible = !audible;
  enableSound(audible);
  $("audio").textContent = audible ? "Geluid aan" : "Geluid uit";
  $("audio").setAttribute("aria-pressed",audible);
  $("audio").setAttribute("aria-label",$("audio").textContent);
  if (audible) sound("bomb");
};
$("menu-return").onclick = onRestart;
$("drag-mode").onclick = () => {
  ui.dragging = !ui.dragging;
  ui.drag = null;
  ui.throwing = false;
  setMessage("");
  if (!ui.dragging) selectFirstUnit();
  update();
};
$("restore").onclick = () => {
  state = structuredClone(baseline);
  ui.dragging = true;
  ui.throwing = false;
  ui.lastResolve = null;
  ui.log = [];
  setMessage("");
  selectFirstUnit();
  update();
};
for (const mode of ["run","sneak","sprint"]) $(mode).onclick = () => {
  const sel = selectedUnit();
  if (!sel || !currentTeam() || anim) return;
  if (mode === "sprint") {
    if (!sprintLimit(state,sel)) return;
    if (sel.path.some(p => p.quiet)) return setMessage("Verwijder eerst de sluipstappen om te sprinten.");
    sel.action = null;
  } else if (sel.sprint && stepsLeft(sel, moveBudget(state)) < 0) {
    return setMessage("Kort de sprint eerst in of wis het pad.");
  }
  sel.sprint = mode === "sprint";
  sel.quiet = mode === "sneak";
  ui.throwing = false;
  sel.smokeTarget = null;
  setMessage("");
  update();
};
$("smoke").onclick = () => {
  const sel = selectedUnit();
  ui.throwing = !sel.smokeTarget && !ui.throwing;
  sel.smokeTarget = null;
  setMessage(ui.throwing ? "Kies een paars vak. Rook vervangt je pad voor deze ronde." : "");
  update();
};
setupInput(canvas, TILE_SIZE, {
  pickUp(pos) {
    if (!sandbox() || !ui.dragging || anim) return false;
    const unit = unitAt(state,pos.x,pos.y);
    ui.drag = unit ? {unit, pos} : null;
    return !!unit;
  },
  drag(pos) { if (ui.drag) { ui.drag.pos = pos; draw(); } },
  drop(pos) {
    if (!ui.drag) return;
    if (pos && relocate(map,state,ui.drag.unit.id,pos)) {
      ui.lastResolve = null;
      baseline = structuredClone(state);
      setMessage("");
    } else if (pos) setMessage("Kies een vrij vloervak.");
    ui.drag = null;
    update();
  },
  onTileClick, onHover, onUndo, onClear, onConfirm, onDeselect, onAction });
for (const btn of document.querySelectorAll("[data-aim]")) {
  btn.addEventListener("click", () => {
    const sel = selectedUnit();
    if (!currentTeam() || !sel || anim) return;
    sel.aim = btn.dataset.aim || null;
    update();
  });
}
el.previewVision.addEventListener("change", () => {
  document.getElementById("vision-key").hidden = !el.previewVision.checked;
  draw();
});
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
window.cschess = { get state() { return state; }, get map() { return map; }, update };
