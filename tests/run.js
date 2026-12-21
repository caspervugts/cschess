// Simpele tests zonder framework. Draaien met: npm test  (of: node tests/run.js)

import { stepVision, visibleStep } from "../src/playback.js";
import { parseMap } from "../src/map.js";
import { defaultConfig, maxStepsFor } from "../src/config.js";
import { createGame } from "../src/state.js";
import { clickTile, undoStep } from "../src/planning.js";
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
    return JSON.stringify(s.units.filter((u) => u.team === "T").map((u) => [u.path, u.action]));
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

console.log(failed ? `\n${failed} test(s) gefaald\n` : "\nAlle tests geslaagd\n");
process.exit(failed ? 1 : 0);
