// Game-state. Pure functies: geen DOM/canvas.

import { loadout } from "./weapons.js";
import { updateLastSeen } from "./los.js";

export const TEAMS = ["T", "CT"];

/**
 * Maak een nieuwe partij: units op de vaste spawns van de map.
 */
export function createGame(map, config) {
  const units = [];
  for (const team of TEAMS) {
    const spawns = map.unitSpawns[team];
    if (spawns.length < config.unitsPerTeam) {
      throw new Error(`Map "${map.name}" heeft maar ${spawns.length} unit-spawns voor ${team}`);
    }
    for (let i = 0; i < config.unitsPerTeam; i++) {
      units.push({
        id: `${team}${i + 1}`,
        team,
        x: spawns[i].x,
        y: spawns[i].y,
        alive: true, sprint: false, quiet: false, smokeTarget: null,
        weapon: loadout[i] ?? "Rifle",
        facing: team === "T" ? "N" : "S",
        aim: null, // gekozen richting op de bestemming
        path: [],     // geplande stappen [{x,y}], gevuld in de planfase
        action: null, // null | "plant" | "defuse" (dan staat de unit de hele ronde stil)
      });
    }
  }

  const state = {
    clouds: [], grenades: {T:1, CT:2}, heard: {T:[], CT:[]},
    round: 1,
    phase: "plan_T",
    handoverTo: null, // welke fase na het overdrachtscherm komt
    units,
    lastSeen: { T: {}, CT: {} }, // per team: { vijandId: {x,y,round} } — ghosts in de fog
    winner: null,                // "T" | "CT" | "draw" | null
    winReason: null,             // "elimination" | "bomb" | "defuse" | "time"
    bomb: null,                  // { x, y, site, planter, plantedRound, explodesAfterRound, defused, exploded }
    seed: config.seed ?? Math.floor(Math.random() * 2 ** 31), // voor de duel-RNG
    config: { ...config },
  };
  updateLastSeen(map, state);
  return state;
}

// --- Fase-overgangen (hotseat) ---
//
//   plan_T → handover → plan_CT → handover → resolve → resolved ──(winnaar)──→ gameover
//     ↑                                                       │
//     └──────────── handover ← (volgende ronde) ←─────────────┘

/** Team dat nu mag plannen, of null. */
export function planningTeam(state) {
  if (state.phase === "plan_T") return "T";
  if (state.phase === "plan_CT") return "CT";
  return null;
}

/** Huidige speler bevestigt zijn plan → overdrachtscherm. */
export function confirmPlan(state) {
  if (state.phase === "plan_T") {
    state.phase = "handover";
    state.handoverTo = "plan_CT";
  } else if (state.phase === "plan_CT") {
    state.phase = "handover";
    state.handoverTo = "resolve";
  }
}

/** Speler op het overdrachtscherm klikt door. */
export function finishHandover(state) {
  if (state.phase !== "handover") return;
  state.phase = state.handoverTo;
  state.handoverTo = null;
}

/** Na het afspelen: volgende ronde, via overdrachtscherm naar T. */
export function nextRound(state) {
  for (const u of state.units) { u.path = []; u.action = null; u.sprint = false; }
  state.round += 1;
  state.clouds = state.clouds.filter(c => c.until >= state.round);
  state.phase = "handover";
  // Alle T dood maar de bom ligt nog: T hoeft niet te plannen.
  state.handoverTo = state.units.some((u) => u.alive && u.team === "T") ? "plan_T" : "plan_CT";
}

export function unitsOf(state, team) {
  return state.units.filter((u) => u.team === team);
}

export function aliveUnits(state, team) {
  return state.units.filter((u) => u.alive && (!team || u.team === team));
}

export function unitAt(state, x, y) {
  return state.units.find((u) => u.alive && u.x === x && u.y === y) ?? null;
}
