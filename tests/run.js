import { inviteUrl, isInvite } from "../src/invite.js";
import { planFor, applyPlan } from "../src/pvp.js";
import { arenas } from "../src/maps/arenas.js";
import { canThrow, field, footsteps, relocate } from "../src/field.js";
import { boardPoint } from "../src/projection.js";
// Simpele tests zonder framework. Draaien met: npm test  (of: node tests/run.js)

import { plannedFacing } from "../src/facing.js";
import { weaponRange } from "../src/weapons.js";
import { stepVision, visibleStep } from "../src/playback.js";
import { holdsCorner, modifiers } from "../src/tactics.js";
import { duelScene } from "../src/duel.js";
import { parseMap } from "../src/map.js";
import { defaultConfig, maxStepsFor, moveBudget, sprintLimit } from "../src/config.js";
import { createGame, nextRound } from "../src/state.js";
import { clickTile, undoStep, reachableTiles, stepsLeft } from "../src/planning.js";
import { resolveRound, duelChance, checkWinner, canPlant, canDefuse } from "../src/rules.js";
import { hasLOS, canSee, teamVision } from "../src/los.js";
import { createRng } from "../src/rng.js";
import { planBot, createBotMemory } from "../src/bot.js";
import { simpleMap } from "../src/maps/simple.js";

let failed = 0;
function test(name, fn) {
  try { fn(); console.log("  ok  ", name); }
  catch (e) { failed++; console.log("  FAIL", name, "\n       ", e.message); }
}
function eq(actual, expected, msg = "") {
  const a = JSON.stringify(actual), b = JSON.stringify(expected);
  if (a !== b) throw new Error(`${msg} verwacht ${b}, kreeg ${a}`);
}

// Kleine testmap: open veld 12×7 met een muurtje in het midden.
//   T-spawns links, CT-spawns rechts.
const testMap = parseMap({
  name: "test",
  unitSpawns: {
    T:  [{ x: 1, y: 1 }, { x: 1, y: 3 }, { x: 1, y: 5 }],
    CT: [{ x: 10, y: 1 }, { x: 10, y: 3 }, { x: 10, y: 5 }],
  },
  rows: [
    "############",
    "#T........C#",
    "#T...#....C#",
    "#T...#....C#",
    "#T...#....C#",
    "#T......aaC#",
    "############",
  ],
});

const P = (...a) => a.map(([x, y]) => ({ x, y }));
const U = (s, id) => s.units.find((u) => u.id === id);
const cfg = (over = {}) => ({ ...defaultConfig, ...over });

/** Game op de testmap, met alleen de gegeven units in leven en op gegeven posities. */
function setup(positions, over) {
  const s = createGame(testMap, cfg(over));
  for (const u of s.units) {
    // Op de testmap staan de teams links en rechts tegenover elkaar.
    u.facing = u.team === "T" ? "E" : "W";
    const p = positions[u.id];
    if (p) { u.x = p[0]; u.y = p[1]; } else u.alive = false;
  }
  return s;
}
const always = (v) => () => v; // nep-RNG

console.log("\nMap & planning");
test("demo-map is geldig en alle vloer bereikbaar", () => {
  const m = parseMap(simpleMap);
  eq(m.unitSpawns.T.length, 3);
});
test("pad plannen: verlengen, inkorten, undo", () => {
  const s = createGame(parseMap(simpleMap), defaultConfig);
  const m = parseMap(simpleMap);
  const t2 = U(s, "T2");
  eq(clickTile(m, t2, 11, 17, 4), true);
  eq(t2.path.length, 2);
  clickTile(m, t2, 12, 16, 4); eq(t2.path.length, 4);
  clickTile(m, t2, 11, 18, 4); eq(t2.path.length, 1);
  undoStep(t2); eq(t2.path.length, 0);
});

console.log("\nLine of sight");
test("muur blokkeert zicht", () => {
  eq(hasLOS(testMap, { x: 3, y: 3 }, { x: 8, y: 3 }), false);
});
test("vrij zicht over open vloer", () => {
  eq(hasLOS(testMap, { x: 3, y: 1 }, { x: 8, y: 1 }), true);
});
test("LOS is symmetrisch", () => {
  for (let y1 = 1; y1 <= 5; y1++) for (let x1 = 1; x1 <= 10; x1++)
    for (let y2 = 1; y2 <= 5; y2++) for (let x2 = 1; x2 <= 10; x2++) {
      const a = { x: x1, y: y1 }, b = { x: x2, y: y2 };
      if (hasLOS(testMap, a, b) !== hasLOS(testMap, b, a)) throw new Error(`asymmetrisch ${x1},${y1} ↔ ${x2},${y2}`);
    }
});
test("bereik telt", () => {
  eq(canSee(testMap, { x: 1, y: 1 }, { x: 7, y: 1 }, 6), true);
  eq(canSee(testMap, { x: 1, y: 1 }, { x: 8, y: 1 }, 6), false);
});
test("fog: vijand achter muur niet zichtbaar", () => {
  const s = setup({ T1: [4, 3], CT1: [6, 3] });
  eq(teamVision(testMap, s.units, "T", 6).has("6,3"), false);
});
test("afspelen: verborgen route blijft geheim tot contact, ook bij verlies", () => {
  for (const team of ["T", "CT"]) {
    const s = setup({ T1: [1, 1], CT1: [9, 1] }, { range: 6 });
    const enemy = team === "T" ? "CT1" : "T1";
    U(s, enemy).path = team === "T" ? P([8, 1], [7, 1]) : P([2, 1], [3, 1]);
    const { frames } = resolveRound(s, testMap, () => team === "T" ? .99 : 0);
    for (const i of [1, 2]) {
      const a = frames[i - 1].positions, b = frames[i].positions;
      const vision = stepVision(testMap, s, a, b, frames[i].events, team);
      eq(visibleStep(vision, a[enemy], b[enemy], .8), null);
      eq(visibleStep(vision, a[enemy], b[enemy], 1), i === 2 ? 1 : null);
    }
  }
});

test("afspelen: een muur houdt een vijand in de mist", () => {
  const s = setup({ T1: [4, 3], CT1: [6, 3] });
  const { frames } = resolveRound(s, testMap, () => .5);
  const [a, b] = frames.map(f => f.positions);
  const vision = stepVision(testMap, s, a, b, [], "T");
  eq(visibleStep(vision, a.CT1, b.CT1, 1), null);
});

test("hotseat: alleen de twee contacttegels worden zichtbaar", () => {
  const s = setup({ T1: [1, 1], CT1: [8, 1], CT2: [10, 5] });
  U(s, "CT1").path = P([7, 1]);
  const { frames: [a, b] } = resolveRound(s, testMap, () => .5);
  const vision = stepVision(testMap, s, a.positions, b.positions, b.events, null);
  eq([...vision.start], []);
  eq([...vision.end], ["1,1", "7,1"]);
  eq(visibleStep(vision, a.positions.CT1, b.positions.CT1, .9), null);
  eq(visibleStep(vision, a.positions.CT2, b.positions.CT2, 1), null);
});

test("ghost: gesneuvelde unit verraadt waar de schutter stond", () => {
  // T1 ziet CT1 en verliest het duel; T2 (achter de muur) ziet CT1 niet.
  const s = setup({ T1: [3, 1], T2: [2, 3], CT1: [8, 1] });
  eq(s.lastSeen.T.CT1, undefined, "start: nog niet gezien");
  const r = resolveRound(s, testMap, always(0.99)); // CT1 wint
  eq(U(r.state, "T1").alive, false);
  eq([r.state.lastSeen.T.CT1.x, r.state.lastSeen.T.CT1.y], [8, 1], "ghost op positie CT1");
  eq(r.state.lastSeen.CT.T1, undefined, "geen ghost van dode unit");
});
test("ghost verdwijnt als je de plek weer ziet en de vijand er niet staat", () => {
  const s = setup({ T1: [2, 3], CT1: [10, 5] });
  s.lastSeen.T.CT1 = { x: 3, y: 3, round: 0 };
  const r = resolveRound(s, testMap, always(0.0));
  eq(r.state.lastSeen.T.CT1, undefined);
});

console.log("\nDuels");
test("winkans: stilstaan geeft bonus", () => {
  eq(duelChance(false, true, 0.15), 0.65);
  eq(duelChance(true, false, 0.15), 0.35);
  eq(duelChance(true, true, 0.15), 0.5);
  eq(duelChance(false, false, 0.15), 0.5);
  eq(duelChance(false, true, 0.6), 0.9, "geclampt");
});
test("vijanden in zicht → duel, verliezer dood", () => {
  const s = setup({ T1: [3, 1], CT1: [8, 1] });
  const r = resolveRound(s, testMap, always(0.0)); // roll 0 → A (T1) wint
  eq(U(r.state, "CT1").alive, false);
  eq(U(r.state, "T1").alive, true);
  eq(r.state.winner, "T");
});
test("geen zicht → geen duel", () => {
  const s = setup({ T1: [4, 3], CT1: [6, 3] });
  const r = resolveRound(s, testMap, always(0.0));
  eq(r.frames.flatMap((f) => f.events).some((e) => e.type === "duel"), false);
});
test("units die elkaar kruisen in een gang → duel", () => {
  // range 0: alleen zelfde vakje/kruisen telt
  const s = setup({ T1: [4, 1], CT1: [5, 1] }, { range: 0 });
  U(s, "T1").path = P([5, 1]);
  U(s, "CT1").path = P([4, 1]);
  const r = resolveRound(s, testMap, always(0.0));
  eq(r.frames[1].events.filter((e) => e.type === "duel").length, 1);
});
test("op hetzelfde vakje → duel", () => {
  const s = setup({ T1: [4, 1], CT1: [6, 1] }, { range: 0 });
  U(s, "T1").path = P([5, 1]);
  U(s, "CT1").path = P([5, 1]);
  const r = resolveRound(s, testMap, always(0.0));
  eq(r.frames[1].events.filter((e) => e.type === "duel").length, 1);
});
test("duellisten stoppen hun pad", () => {
  const s = setup({ T1: [3, 1], CT1: [8, 1] });
  U(s, "T1").path = P([4, 1], [4, 2], [4, 3]);
  const r = resolveRound(s, testMap, always(0.0));
  eq([U(r.state, "T1").x, U(r.state, "T1").y], [4, 1], "T1 stopt na het duel in tick 1");
});
test("dichtstbijzijnde eerst; dode unit vecht niet meer", () => {
  // T1 ziet CT1 (afstand 2) en CT2 (afstand 4). T1 verliest het eerste duel → geen tweede.
  const s = setup({ T1: [4, 1], CT1: [6, 1], CT2: [8, 1] });
  const r = resolveRound(s, testMap, always(0.99)); // roll hoog → B wint
  const duels = r.frames.flatMap((f) => f.events).filter((e) => e.type === "duel");
  eq(duels.length, 1);
  eq(duels[0].b, "CT1");
  eq(r.state.winner, "CT");
});
test("stilstaande unit krijgt bonus in duel", () => {
  const s = setup({ T1: [3, 2], CT1: [8, 1] });
  U(s, "T1").aim = "E";
  U(s, "T1").path = P([3, 1]); // loopt het zicht in, CT1 houdt de hoek
  const r = resolveRound(s, testMap, always(0.0));
  const d = r.frames.flatMap((f) => f.events).find((e) => e.type === "duel");
  eq(d.chanceA, 0.35);
});
test("zelfde seed → zelfde uitkomst", () => {
  const run = () => {
    const s = setup({ T1: [3, 1], T2: [3, 5], CT1: [8, 1], CT2: [8, 5] });
    return resolveRound(s, testMap, createRng(42)).state.units.map((u) => u.alive);
  };
  eq(run(), run());
});

test("stappen per ronde: 8, 6, daarna 4", () => {
  eq([1, 2, 3, 4, 10].map((r) => maxStepsFor(defaultConfig, r)), [8, 6, 4, 4, 4]);
});
test("resolve gebruikt het stappenschema", () => {
  const s = setup({ T1: [1, 1], CT1: [10, 5] });
  eq(resolveRound(s, testMap, always(0)).frames.length - 1, 8, "ronde 1");
  s.round = 3;
  eq(resolveRound(s, testMap, always(0)).frames.length - 1, 4, "ronde 3");
});

console.log("\nWinnen");
test("rondelimiet zonder bom-regels → gelijkspel", () => {
  const s = setup({ T1: [1, 1], CT1: [10, 5] }, { bomb: false });
  s.round = s.config.roundLimit;
  eq(checkWinner(s), { winner: "draw", reason: "time" });
});
test("rondelimiet, bom niet geplant → CT wint", () => {
  const s = setup({ T1: [1, 1], CT1: [10, 5] });
  s.round = s.config.roundLimit;
  eq(checkWinner(s), { winner: "CT", reason: "time" });
});
test("beide teams nog in leven → geen winnaar", () => {
  eq(checkWinner(setup({ T1: [1, 1], CT1: [10, 5] })), null);
});

console.log("\nBom");
// Bombsite in de testmap: (8,5) en (9,5). CT staat ver weg buiten zicht achter de muur.
test("planten kan alleen op een bombsite", () => {
  const s = setup({ T1: [8, 5], T2: [3, 5], CT1: [10, 1] });
  eq(canPlant(testMap, s, U(s, "T1")), true);
  eq(canPlant(testMap, s, U(s, "T2")), false);
  eq(canPlant(testMap, s, U(s, "CT1")), false, "CT kan niet planten");
});
test("bom planten lukt na een ronde stilstaan", () => {
  const s = setup({ T1: [8, 5], CT1: [10, 1] }, { range: 2 });
  U(s, "T1").action = "plant";
  const r = resolveRound(s, testMap, always(0));
  eq(r.state.bomb && [r.state.bomb.x, r.state.bomb.y, r.state.bomb.site], [8, 5, "A"]);
  eq(r.state.bomb.explodesAfterRound, 1 + s.config.bombRounds);
  eq(r.state.winner, null);
});
test("duel onderbreekt het planten", () => {
  const s = setup({ T1: [8, 5], CT1: [8, 2] });
  U(s, "T1").action = "plant";
  U(s, "T1").aim = "N";
  const r = resolveRound(s, testMap, always(0)); // T1 wint het duel, maar is onderbroken
  eq(r.state.bomb, null);
  eq(r.frames.flatMap((f) => f.events).some((e) => e.type === "plant_failed"), true);
});
test("pad wordt genegeerd bij planten (stilstaan)", () => {
  const s = setup({ T1: [8, 5], CT1: [10, 1] }, { range: 2 });
  U(s, "T1").action = "plant";
  U(s, "T1").path = P([7, 5]);
  const r = resolveRound(s, testMap, always(0));
  eq([U(r.state, "T1").x, r.state.bomb?.x], [8, 8]);
});
test("bom ontploft na bombRounds rondes → T wint", () => {
  const s = setup({ T1: [1, 1], CT1: [10, 1] }, { range: 2 });
  s.bomb = { x: 8, y: 5, site: "A", planter: "T1", plantedRound: 1, explodesAfterRound: 4, defused: false, exploded: false };
  s.round = 3;
  eq(resolveRound(s, testMap, always(0)).state.winner, null, "ronde 3: nog niet");
  s.round = 4;
  const r = resolveRound(s, testMap, always(0));
  eq([r.state.winner, r.state.winReason], ["T", "bomb"]);
});
test("defusen op de bom → CT wint", () => {
  const s = setup({ T1: [1, 1], CT1: [8, 5] }, { range: 2 });
  s.bomb = { x: 8, y: 5, site: "A", planter: "T1", plantedRound: 1, explodesAfterRound: 4, defused: false, exploded: false };
  s.round = 4; // zelfs in de ontploffingsronde
  eq(canDefuse(s, U(s, "CT1")), true);
  U(s, "CT1").action = "defuse";
  const r = resolveRound(s, testMap, always(0));
  eq([r.state.winner, r.state.winReason], ["CT", "defuse"]);
});
test("alle T dood maar bom ligt → spel gaat door", () => {
  const s = setup({ CT1: [10, 1] });
  s.bomb = { x: 8, y: 5, site: "A", planter: "T1", plantedRound: 1, explodesAfterRound: 4, defused: false, exploded: false };
  eq(checkWinner(s), null);
});
test("alle CT dood → T wint, ook zonder bom", () => {
  eq(checkWinner(setup({ T1: [1, 1] })), { winner: "T", reason: "elimination" });
});
test("maar één T plant per ronde", () => {
  const s = setup({ T1: [8, 5], T2: [9, 5], CT1: [10, 1] }, { range: 2 });
  U(s, "T1").action = "plant";
  U(s, "T2").action = "plant";
  const r = resolveRound(s, testMap, always(0));
  const ev = r.frames.flatMap((f) => f.events).filter((e) => e.type.startsWith("plant"));
  eq(ev.map((e) => `${e.type}:${e.unit}`), ["plant:T1"]);
});
test("na de ronde zijn acties gewist", () => {
  const s = setup({ T1: [8, 5], CT1: [10, 1] }, { range: 2 });
  U(s, "T1").action = "plant";
  eq(U(resolveRound(s, testMap, always(0)).state, "T1").action, null);
});

console.log("\nKijkrichting en wapens");
test("zichtkegel omvat de diagonalen, maar geen zij- of achtervakjes", () => {
  const pos = { x: 3, y: 3, facing: "N" };
  for (const [x, y, expected] of [[3,1,true], [4,2,true], [4,3,false], [3,4,false]]) {
    eq(canSee(testMap, pos, {x,y}, 6), expected);
  }
});
test("auto volgt laatste stap, handmatig draaien gebeurt pas bij aankomst", () => {
  const s = setup({ T1: [1, 1], CT1: [10, 5] });
  const u = U(s, "T1");
  u.path = P([2,1], [2,2]);
  eq(plannedFacing(u), "S");
  u.aim = "W";
  eq(plannedFacing(u), "W");
  const r = resolveRound(s, testMap, always(0));
  eq(r.frames[1].positions.T1.facing, "E");
  eq(r.frames[2].positions.T1.facing, "W");
  eq(U(r.state, "T1").aim, null);
  eq(U(r.state, "T1").facing, "W");
});
test("voortijdig duel annuleert de geplande draai", () => {
  const s = setup({ T1: [1, 1], CT1: [8, 1], CT2: [10,5] });
  Object.assign(U(s, "T1"), { path: P([2,1], [3,1]), aim: "W" });
  eq(U(resolveRound(s, testMap, always(0)).state, "T1").facing, "E");
});
test("blind aan beide kanten geeft geen duel, flank en rug verhogen kans", () => {
  const s = setup({ T1: [2, 1], CT1: [6, 1] });
  const duel = () => resolveRound(s, testMap, always(0)).frames[1].events.find(e => e.type === "duel");
  eq(duel().chanceA, .5);
  U(s, "CT1").aim = "S";
  eq(duel().chanceA, .6);
  U(s, "CT1").aim = "E";
  eq(duel().chanceA, .7);
  U(s, "T1").aim = "W";
  eq(duel(), undefined);
});
test("wapenbereik en SMG in beweging", () => {
  const s = setup({ T2: [1,1], CT1: [6,1] });
  eq(s.units.slice(0,3).map(u => weaponRange(u, 6)), [6,4,10]);
  U(s,"T2").path = P([2,1]);
  const d = resolveRound(s, testMap, always(0)).frames[1].events.find(e => e.type === "duel");
  eq(d.weapons.T2, .15);
  eq(d.chanceA, .5);
});
test("sniper onthult bij een schot alleen het contact, ook buiten SMG-bereik", () => {
  const s = setup({ T2: [1,1], CT3: [10,1] });
  const [a,b] = resolveRound(s, testMap, always(.99)).frames;
  const d = b.events.find(e => e.type === "duel");
  eq(d.weapons.CT3, .1);
  eq(d.weapons.T2, -.2);
  const vision = stepVision(testMap, s, a.positions, b.positions, b.events, "T");
  eq(vision.start.has("10,1"), false);
  eq(vision.end.has("10,1"), true);
  eq(vision.end.has("9,1"), false);
});

test("draaien verruimt het echte zicht pas bij het afspelen", () => {
  const s = setup({ T1: [1,1], CT1: [6,1] });
  Object.assign(U(s, "T1"), { facing: "S", aim: "E" });
  U(s, "CT1").facing = "E";
  eq(teamVision(testMap, s.units, "T", 6).has("6,1"), false);
  const [a,b] = resolveRound(s, testMap, always(0)).frames;
  const vision = stepVision(testMap, s, a.positions, b.positions, b.events, "T");
  eq(vision.start.has("4,1"), false);
  eq(vision.end.has("4,1"), true);
  eq(b.events.find(e => e.type === "duel").chanceA, .7);
});

console.log("\nDekking en steun");
const firstDuels = (s, roll = 0) => resolveRound(s, testMap, always(roll))
  .frames[1].events.filter(e => e.type === "duel");

test("hoekdekking geldt vooraan, niet in de rug, naast een lange muur of van dichtbij", () => {
  const s = setup({ T1: [5,1], CT1: [9,1] });
  const u = U(s, "T1");
  eq(holdsCorner(testMap, u), true);
  eq(holdsCorner(testMap, { ...u, x: 4 }), false);
  eq(firstDuels(s)[0].chanceA, .6);
  for (const [x,y] of [[6,1],[2,1],[4,2]]) {
    eq(modifiers(testMap, u, {x,y}, false, false, s.config).dekking, 0);
  }
});
test("steun geeft één bonus en geen tweede worp tegen hetzelfde doel in die stap", () => {
  const s = setup({ T1:[4,1], T2:[3,1], CT1:[7,1] }, { stepsPerRound:[1] });
  const duels = firstDuels(s, .99);
  eq(duels.length, 1);
  eq(duels[0].chanceA, .65);
  eq(duels[0].factors.T1.steun, 15);
  eq(duels[0].winner, "CT1");
  eq(JSON.stringify(duels[0]).includes("T2"), false, "helper blijft anoniem");
});
test("ook CT krijgt steun en de helper stopt op het contactmoment", () => {
  const s = setup({ T1:[4,1], CT1:[7,1], CT2:[9,1] });
  U(s,"CT2").path = P([8,1],[8,2]);
  const r = resolveRound(s, testMap, always(.99));
  const d = r.frames[1].events.find(e => e.type === "duel");
  eq(d.chanceA, .35);
  eq(d.factors.CT1.steun, 15);
  eq(U(r.state,"CT2").y, 1);
});
test("geen steun buiten bereik, achter een muur, bij wegkijken of tijdens planten", () => {
  for (const [x,y,extra] of [[2,1,{}],[4,3,{}],[3,1,{facing:"W"}],[3,1,{action:"plant"}]]) {
    const s = setup({ T1:[4,1], T2:[x,y], CT1:[7,1] });
    Object.assign(U(s,"T2"),extra);
    eq(firstDuels(s)[0].factors.T1.steun, 0);
  }
});
test("dekking, rug en steun samen respecteren de bovengrens", () => {
  const s = setup({ T1:[5,1], T3:[2,1], CT1:[8,1] });
  U(s,"CT1").facing = "E";
  const d = firstDuels(s)[0];
  eq([d.factors.T1.dekking,d.factors.T1.rug,d.factors.T1.steun], [10,20,15]);
  eq(d.chanceA,.9);
});

console.log("\nBot");
const demo = parseMap(simpleMap);
const validPaths = (s) => s.units.every((u) => {
  let prev = u;
  return u.path.every((p) => {
    const ok = Math.abs(p.x - prev.x) + Math.abs(p.y - prev.y) === 1 && !demo.tiles[p.y][p.x].wall;
    prev = p;
    return ok;
  });
});
test("bot plant geldige paden binnen het aantal stappen", () => {
  for (const team of ["T", "CT"]) {
    const s = createGame(demo, { ...defaultConfig, seed: 5 });
    planBot(s, demo, team, createRng(1), createBotMemory());
    eq(validPaths(s), true, team);
    eq(s.units.every((u) => u.path.length <= 8), true, team + " max stappen");
    eq(s.units.filter((u) => u.team !== team).every((u) => u.path.length === 0), true, "raakt andere team niet aan");
  }
});
test("bot spiekt niet: vijandposities veranderen niets aan zijn plan", () => {
  const plan = (ctPos) => {
    const s = createGame(demo, { ...defaultConfig, seed: 5 });
    ctPos.forEach(([x, y], i) => Object.assign(s.units[3 + i], { x, y }));
    s.lastSeen.T = {}; // zelfde kennis
    planBot(s, demo, "T", createRng(9), createBotMemory());
    return JSON.stringify(s.units.filter((u) => u.team === "T").map((u) => [u.path, u.action, u.aim]));
  };
  eq(plan([[10, 2], [12, 2], [13, 2]]), plan([[2, 9], [20, 12], [11, 10]]));
});
test("T-bot plant zodra de planter op de doel-site staat", () => {
  const s = createGame(demo, { ...defaultConfig, seed: 5 });
  const mem = createBotMemory();
  planBot(s, demo, "T", createRng(3), mem); // kiest doel + planter
  const planter = U(s, mem.planter);
  Object.assign(planter, mem.plantTile);
  planBot(s, demo, "T", createRng(4), mem);
  eq(planter.action, "plant");
});
test("CT-bot gaat defusen als hij op de bom staat", () => {
  const s = createGame(demo, { ...defaultConfig, seed: 5 });
  s.bomb = { x: 18, y: 2, site: "A", planter: "T1", plantedRound: 1, explodesAfterRound: 4, defused: false, exploded: false };
  Object.assign(U(s, "CT1"), { x: 18, y: 2 });
  planBot(s, demo, "CT", createRng(3), createBotMemory());
  eq(U(s, "CT1").action, "defuse");
});
test("bot tegen bot: 50 partijen lopen af", () => {
  for (let g = 1; g <= 50; g++) {
    let s = createGame(demo, { ...defaultConfig, seed: g });
    const mT = createBotMemory(), mCT = createBotMemory();
    while (!s.winner) {
      planBot(s, demo, "T", createRng(g * 100 + s.round), mT);
      planBot(s, demo, "CT", createRng(g * 200 + s.round), mCT);
      s = resolveRound(s, demo, createRng(g * 300 + s.round)).state;
      if (!s.winner) s.round++;
      if (s.round > 40) throw new Error(`partij ${g} loopt niet af`);
    }
  }
});

console.log("\nDuelanimatie");
const duel = { a: "T1", b: "CT1", winner: "T1", loser: "CT1" };
test("camera houdt beide figuren in beeld, ook aan de rand en op dezelfde tegel", () => {
  for (const [x,y,bx,by] of [[1,1,1,1], [22,22,22,22], [1,2,1,12], [12,22,22,22], [1,1,2,1]]) {
    const positions = { T1: {x,y}, CT1: {x:bx,y:by} };
    for (const t of [0,.12,.5,.95,1]) {
      const scene = duelScene([duel], t, positions, 24, 24, false);
      for (const actor of scene.actors) {
        for (const axis of ["x","y"]) {
          const center = (actor[axis] + .5) * scene.scale - scene[axis];
          const margin = .6 * scene.scale;
          eq(center >= margin && center <= 24 - margin, true, axis);
        }
      }
      if (t === 0 || t === 1) eq(scene.scale, 1);
      if (t === .5) eq(scene.actors[0].x !== scene.actors[1].x || scene.actors[0].y !== scene.actors[1].y, true);
    }
  }
});
test("duels in één stap volgen de spelvolgorde zonder toekomstige doden te tonen", () => {
  const events = [duel, { a:"T1", b:"CT2", winner:"CT2", loser:"T1" }];
  const positions = { T1:{x:1,y:1}, CT1:{x:4,y:1}, CT2:{x:6,y:1} };
  const first = duelScene(events, .5, positions, 24, 24, false);
  const second = duelScene(events, 1.5, positions, 24, 24, true);
  eq(first.fallen.size, 0);
  eq(second.event.winner, "CT2");
  eq([...second.fallen], ["CT1"]);
  eq(second.scale, 1, "minder beweging");
  eq(positions.T1, {x:1,y:1});
});

console.log("\nKaarten en sandbox");
for (const def of arenas) {
  test(def.name + ": alle vloer bereikbaar, twee sites en speelbare botpartijen", () => {
    const m = parseMap(def);
    const start = {...m.unitSpawns.T[0],path:[]};
    eq(reachableTiles(m,start,600).size+1,m.tiles.flat().filter(t=>!t.wall).length);
    for (const site of ["A","B"]) eq(m.tiles.flat().filter(t=>t.zone==="site_"+site).length>=3,true);
    for(let seed=1;seed<=5;seed++) {
      let game=createGame(m,{...defaultConfig,seed});
      const memory={T:createBotMemory(),CT:createBotMemory()};
      while(!game.winner) {
        for(const team of ["T","CT"]) planBot(game,m,team,createRng(seed*10+game.round),memory[team]);
        for(const u of game.units) eq(stepsLeft(u,moveBudget(game,u))>=0,true);
        game=resolveRound(game,m,createRng(seed+game.round)).state;
        if(!game.winner) nextRound(game);
        if(game.round>25) throw Error("partij loopt door");
      }
    }
  });
}
test("sandbox verplaatst beide teams en weigert muren en bezette vakken",()=>{
  const s=setup({T1:[2,1], CT1:[8,1]});
  U(s,"T1").path=P([3,1]);
  eq(relocate(testMap,s,"CT1",{x:5,y:2}),false);
  eq(relocate(testMap,s,"T1",{x:8,y:1}),false);
  eq(relocate(testMap,s,"CT1",{x:7,y:1}),true);
  eq(relocate(testMap,s,"T1",{x:4,y:1}),true);
  eq(U(s,"T1").path,[]);
  eq(s.lastSeen.T.CT1.x,7);
});
test("bovenaanzicht koppelt elk vak aan de juiste plek op een geschaald bord", () => {
  const canvas = {
    width: 768, height: 768,
    getBoundingClientRect: () => ({ left: 12, top: 55, width: 480, height: 480 }),
  };
  for (let x = 16; x < 768; x += 32) for (let y = 16; y < 768; y += 32) {
    eq(boardPoint(canvas, 12 + x * 480 / 768, 55 + y * 480 / 768), { x, y });
  }
});

console.log("\nSluipen en geluid");
test("gemengd pad kost 1/2/1 punten, undo geeft het juiste budget terug",()=>{
  const s=setup({T1:[1,1],CT1:[10,5]},{stepsPerRound:[4]});
  const u=U(s,"T1");
  clickTile(testMap,u,2,1,4);
  u.quiet=true;
  clickTile(testMap,u,3,1,4);
  eq(stepsLeft(u,4),1);
  eq(clickTile(testMap,u,4,1,4),false);
  u.quiet=false;
  clickTile(testMap,u,4,1,4);
  const r=resolveRound(s,testMap,always(0));
  eq(r.frames.map(f=>f.positions.T1.x),[1,2,2,3,4]);
  undoStep(u);undoStep(u);
  eq(stepsLeft(u,4),3);
});
test("voetstappen verraden alleen een zone, sluipen blijft stil",()=>{
  const s=setup({T1:[1,1],CT1:[5,1]},{stepsPerRound:[2]});
  U(s,"T1").facing="W";
  U(s,"CT1").path=P([6,1]);
  const noises=()=>resolveRound(s,testMap,always(0)).frames.flatMap(f=>f.events).filter(e=>e.type==="noise");
  eq(noises(),[{tick:1,type:"noise",team:"T",zone:{x:5.5,y:1.5}}]);
  U(s,"CT1").path[0].quiet=true;
  eq(noises(),[]);
});
test("muren dempen geluid en meerdere lopers in één gebied geven één signaal",()=>{
  const s=setup({T1:[3,3],CT1:[7,3],CT2:[7,2]});
  const runners=[U(s,"CT1"),U(s,"CT2")];
  const hear=()=>footsteps(testMap,testMap,s.units.filter(u=>u.alive),runners,"T",6);
  eq(hear(),[]);
  Object.assign(U(s,"T1"),{x:3,y:1,facing:"W"});
  Object.assign(runners[0],{x:6,y:1});
  Object.assign(runners[1],{x:7,y:1});
  eq(hear().length,1);
});

console.log("\nRook");
test("rook blokkeert schoten en zicht twee rondes, maar geen beweging",()=>{
  const s=setup({T1:[1,1],CT1:[7,1]},{stepsPerRound:[1]});
  U(s,"T1").smokeTarget={x:4,y:1};
  const r=resolveRound(s,testMap,always(0));
  eq(r.state.grenades,{T:0,CT:2});
  eq(s.grenades,{T:1,CT:2});
  eq(r.state.winner,null);
  const m=field(testMap,r.state.clouds);
  eq(hasLOS(m,{x:1,y:1},{x:7,y:1}),false);
  eq(hasLOS(m,{x:3,y:1},{x:4,y:1}),false);
  eq(clickTile(m,U(r.state,"T1"),4,1,4),true);
  nextRound(r.state);
  const r2=resolveRound(r.state,testMap,always(0));
  eq(r2.state.winner,null);
  nextRound(r2.state);
  eq(r2.state.clouds,[]);
  eq(resolveRound(r2.state,testMap,always(0)).state.winner,"T");
});
test("rookvoorraad, werplimiet en massieve muren",()=>{
  const s=setup({T1:[1,1],T2:[2,1],CT1:[10,5]});
  eq(canThrow(testMap,U(s,"T1"),{x:7,y:1}),false);
  eq(canThrow(testMap,{x:4,y:3},{x:6,y:3}),false);
  for(const id of ["T1","T2"]) U(s,id).smokeTarget={x:4,y:1};
  const r=resolveRound(s,testMap,always(0));
  eq(r.state.clouds.length,1);
  eq(r.state.grenades.T,0);
});

console.log("\nOnline PvP");
test("uitnodiging behoudt de Pages-map en deelt alleen het sessietoken", () => {
  const token = "1234567890abcdef".repeat(2);
  const url = new URL(inviteUrl("https://example.org/cschess/?debug=1#old",token));
  eq(url.href, "https://example.org/cschess/#play=" + token);
  eq(isInvite(url.hash.slice(6)),true);
  for (const invalid of ["", token.slice(1), token+"x", "z".repeat(32)]) eq(isInvite(invalid),false);
});

test("beide spelers berekenen dezelfde ronde na uitwisseling van plannen", () => {
  const a = createGame(testMap, cfg({seed: 143}));
  const b = structuredClone(a);
  U(a,"T1").path = [{x:2,y:1,quiet:true},{x:3,y:1}];
  U(a,"T1").aim = "E";
  U(a,"T2").smokeTarget = {x:3,y:3};
  U(b,"CT1").path = P([9,1],[8,1]);
  applyPlan(a,testMap,"CT",planFor(b,"CT"));
  applyPlan(b,testMap,"T",planFor(a,"T"));
  eq(resolveRound(a,testMap,createRng(a.seed)),resolveRound(b,testMap,createRng(b.seed)));
});
test("ongeldige orders wijzigen geen enkel stuk", () => {
  const state = createGame(testMap, cfg({stepsPerRound:[1]}));
  const before = structuredClone(state);
  for (const bad of [{id:"CT1"}, {path:P([5,3])}, {path:[{x:2,y:3,quiet:true}]},
      {action:"plant"}, {aim:"NE"}, {smokeTarget:{x:10,y:2}}]) {
    const plan = planFor(state,"T");
    plan[0].aim = "E";
    Object.assign(plan[1],bad);
    let rejected = false;
    try { applyPlan(state,testMap,"T",plan); } catch { rejected = true; }
    eq(rejected,true);
    eq(state,before);
  }
});

console.log("\nRetake");
function retake(positions) {
  const state = setup(positions);
  state.round = 6;
  state.bomb = {x:8,y:5,site:"A",plantedRound:5,explodesAfterRound:10};
  return state;
}
test("alleen CT kan in de eerste drie rondes na de plant sprinten", () => {
  const s = retake({T1:[1,1], CT1:[10,5]});
  const ct = U(s,"CT1"), t = U(s,"T1");
  for (const [i,limit] of [10,8,6,0,0].entries()) {
    s.round = 6+i;
    eq(sprintLimit(s,ct),limit);
    eq(sprintLimit(s,t),0);
    eq(moveBudget(s,ct),4);
  }
  s.bomb = null;
  eq(sprintLimit(s,ct),0);
});

for (const def of arenas) {
  test(def.name + ": verste route B → A en defuse binnen vijf rondes zonder tegenstand", () => {
    const m = parseMap(def);
    let s = createGame(m, cfg());
    const ct = U(s,"CT1");
    for (const u of s.units) u.alive = u === ct;
    let longest = 0, goal;
    m.tiles.forEach((row,y) => row.forEach((tile,x) => {
      if (tile.zone !== "site_B") return;
      for (const p of reachableTiles(m,{x,y,path:[]},600).values()) {
        if (m.tiles[p.y][p.x].zone !== "site_A" || p.dist <= longest) continue;
        longest = p.dist;
        Object.assign(ct,{x,y});
        goal = {x:p.x,y:p.y};
      }
    }));
    eq(longest > 20,true);
    s.round = 5;
    s.bomb = {...goal,site:"A",plantedRound:5,explodesAfterRound:5+s.config.bombRounds};
    const route = {...ct,path:[]};
    clickTile(m,route,goal.x,goal.y,600);
    eq(route.path.length,longest);
    for (let i=0; i<4; i++) {
      nextRound(s);
      const runner = U(s,"CT1");
      runner.sprint = i < 3;
      runner.path = route.path.splice(0,moveBudget(s,runner));
      s = resolveRound(s,m,always(0)).state;
      eq(s.winner,null);
      eq(U(s,"CT1").sprint,false);
    }
    nextRound(s);
    eq(canDefuse(s,U(s,"CT1")),true);
    eq(resolveRound(s,m,always(0)).state.winReason,"bomb");
    U(s,"CT1").action = "defuse";
    eq(resolveRound(s,m,always(0)).state.winReason,"defuse");
  });
}
test("sprint kost 15 procentpunt en is hoorbaar op grotere afstand", () => {
  const s = retake({T1:[1,1],CT1:[8,1]});
  const ct = U(s,"CT1");
  ct.path = P([7,1]);
  const firstDuel = () => resolveRound(s,testMap,always(0)).frames[1].events.find(e=>e.type==="duel");
  const regular = firstDuel();
  ct.sprint = true;
  const sprint = firstDuel();
  eq(sprint.factors.CT1.sprint,-15);
  eq(Math.round((sprint.chanceA-regular.chanceA)*100),15);
  const t = U(s,"T1");
  t.facing = "W";
  const hear = () => footsteps(testMap,testMap,[t,ct],[ct],"T",6).length;
  for (const [x,y] of [[8,1],[7,3]]) {
    Object.assign(ct,{x,y});
    Object.assign(t,{x:y===1?1:3,y});
    ct.sprint = false;
    eq(hear(),0);
    ct.sprint = true;
    eq(hear(),1);
  }
});
test("PvP accepteert sprinten per CT en weigert sluipen, te lange paden en ongeldige teams", () => {
  const s = retake({T1:[1,5],CT1:[10,1],CT2:[10,2]});
  const ct = U(s,"CT1");
  ct.sprint = true;
  ct.path = P([9,1],[8,1],[7,1],[6,1],[5,1],[4,1],[3,1],[2,1],[1,1],[1,2]);
  const copy = structuredClone(s);
  U(copy,"CT1").sprint = false;
  U(copy,"CT1").path = [];
  applyPlan(copy,testMap,"CT",planFor(s,"CT"));
  eq(resolveRound(copy,testMap,always(0)),resolveRound(s,testMap,always(0)));
  const reject = (team, change) => {
    const plan = structuredClone(planFor(s,team));
    change(plan[0]);
    let failed = false;
    try { applyPlan(copy,testMap,team,plan); } catch { failed = true; }
    eq(failed,true);
  };
  reject("CT",p=>p.sprint=false);
  reject("CT",p=>p.path.push({x:1,y:3}));
  reject("CT",p=>p.path=[{x:9,y:1,quiet:true}]);
  reject("T",p=>Object.assign(p,{sprint:true,path:P([2,5])}));
  copy.round++;
  reject("CT",()=>{});
});
test("CT-bot sprint naar een verre bom en blijft staan om te defusen", () => {
  const s = retake({CT1:[1,5]});
  const ct = U(s,"CT1");
  const plan = () => planBot(s,testMap,"CT",createRng(42),createBotMemory());
  plan();
  eq(ct.sprint,true);
  eq(ct.path.some(p=>p.quiet),false);
  ct.x = 8;
  plan();
  eq([ct.action,ct.sprint],["defuse",false]);
});

console.log(failed ? `\n${failed} test(s) gefaald\n` : "\nAlle tests geslaagd\n");
process.exit(failed ? 1 : 0);
