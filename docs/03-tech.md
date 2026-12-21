# 03 – Technische opzet demo

## Uitgangspunten

- HTML + CSS + vanilla JavaScript + Canvas. **Geen engine, geen framework, geen build-stap.**
- ES-modules, lokaal te draaien met `npx serve .` (of VS Code Live Server).
- **Spellogica strikt gescheiden van rendering.** De regels zijn pure functies; de renderer leest alleen state en events. Zo kunnen we later de top-down renderer vervangen door een papercut/isometrische zonder regels aan te raken.

## Bestandsstructuur

```
cschess/
├── index.html          # canvas, knoppen, overdrachtscherm, debug-panel
├── style.css
├── tests/run.js        # simpele tests zonder framework: npm test
├── docs/
└── src/
    ├── main.js         # fase-state-machine + animatieloop
    ├── state.js        # game-state aanmaken/kopiëren, helpers
    ├── rules.js        # resolveRound(state, map, rng) → { state, frames }
    ├── los.js          # line of sight + zichtbare tegels (fog)
    ├── rng.js          # seedable RNG (bijv. mulberry32)
    ├── map.js          # map parsen, spawns, tegel-helpers
    ├── maps/simple.js  # de demo-map als string-array
    ├── render.js       # canvas tekenen
    ├── input.js        # klikken → pad plannen, undo, bevestigen
    ├── debug.js        # debug-panel: regels tweaken, weergave, seed, herhaling
    ├── bot.js          # simpele bot die één kant speelt (alleen eerlijke informatie)
    └── config.js       # tweakbare parameters (range, steps, bonus...)
```

## Data-model

```js
// Map: string-array, één teken per tegel
// '#' muur, '.' vloer, 'T' T-spawn, 'C' CT-spawn
const map = [
  "########################",
  "#TTT.......#...........#",
  // ...
];

// Game-state
{
  round: 1,
  phase: "plan_T" | "handover" | "plan_CT" | "resolve" | "gameover",
  units: [
    { id: "T1", team: "T", x: 1, y: 1, alive: true, path: [{x,y}, ...] },
    // ...
  ],
  lastSeen: { T: { CT2: {x,y,round} }, CT: { ... } }, // ghosts in fog
  config: { maxSteps: 4, range: 6, holdBonus: 0.15, roundLimit: 15, fog: true },
  seed: 12345,
}
```

## Resolve-algoritme

`resolveRound(state, rng)` is puur: krijgt state + RNG, geeft **nieuwe state + lijst events** terug. De animatie speelt die events af.

```
voor tick = 1..maxSteps:
  vorige = posities
  elke levende unit met resterende stappen → zet 1 stap   (event: move)
  paren = vijandelijke paren met (LOS && afstand ≤ range)
        ∪ paren op zelfde tegel ∪ paren die tegels wisselden
  sorteer paren op afstand
  voor elk paar (a, b) waarvan beide nog leven:
    p = 0.5 + (a stond stil ? bonus : 0) - (b stond stil ? bonus : 0)
    p = clamp(p, 0.1, 0.9)
    winnaar = rng() < p ? a : b                         (event: duel)
    verliezer.alive = false                             (event: death)
    paden van a en b leegmaken (ze stoppen)
  als een team leeg is → stop
```

Events (voor animatie en log):

```js
{ tick: 2, type: "move",  unit: "T1", from: {x,y}, to: {x,y} }
{ tick: 2, type: "duel",  a: "T1", b: "CT3", chanceA: 0.65, winner: "T1" }
{ tick: 2, type: "death", unit: "CT3" }
```

## Line of sight

- Bresenham-lijn van tegelcentrum naar tegelcentrum; geblokkeerd als een tussenliggende tegel een muur is.
- Afstand: Chebyshev of Euclidisch (keuze vastleggen in [beslissingen](04-decisions.md); voorstel Euclidisch).
- `visibleTiles(unit, map, range)` → set tegels voor fog of war; team-zicht = vereniging over alle eigen units.
- LOS symmetrisch houden (als A B ziet, ziet B A), anders worden duels oneerlijk.

## Rendering (v0)

- Tegels als vlakke vierkanten (vloer licht, muur donker).
- Units als gekleurde cirkels met label (T = oranje, CT = blauw).
- Geplande paden als stippellijn met genummerde stappen.
- Fog als donkere overlay; ghosts als halftransparante cirkel.
- Resolve: lineaire interpolatie (lerp) per tick (~300 ms), bij een duel een lijn tussen de units + korte popup met winkans en winnaar.

## Testen

`tests/run.js` (draaien met `npm test`) met een handvol asserts:
- twee units op hetzelfde vakje → duel
- units die door elkaar lopen → duel
- LOS geblokkeerd door muur → geen duel
- unit die twee vijanden ziet → dichtstbijzijnde eerst; dode unit vecht niet meer
- gelijktijdige eliminatie → gelijkspel
- zelfde seed → zelfde uitkomst
