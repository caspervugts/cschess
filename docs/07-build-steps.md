# 07 – Bouwstappen demo

Elke stap levert iets op dat je in de browser kunt zien of spelen. Na elke stap even testen voordat we verder gaan.

## Voortgang

Na de eerste demo zijn sluipen, rook, geluid, sandbox en twee extra kaarten toegevoegd. Zie beslissingen #22 en #23.

| Stap | Status |
|---|---|
| 0 – Projectskelet | ✅ klaar (2026-11-24) |
| 1 – Map en bord | ✅ klaar (2026-11-24) |
| 2 – Units en game-state | ✅ klaar (2026-11-24) |
| 3 – Planfase | ✅ klaar (2026-11-24) |
| 4 – Hotseat-flow | ✅ klaar (2026-11-26) |
| 5 – Resolve: beweging + animatie | ✅ klaar (2026-11-26) |
| 6 – LOS + fog of war | ✅ klaar (2026-11-26) |
| 7 – Duels en winnen | ✅ klaar (2026-11-26) |
| 8 – Debug-panel | ✅ klaar (2026-11-26) — sandbox nu apart in het hoofdmenu |
| 9 – Eerste playtest | 🔄 bezig (playtest #1 gedaan, zie 06) |
| 10 – Bom planten | ✅ klaar (2026-11-26) |
| 11 – Bot-tegenstander | ✅ klaar (2026-11-29) |

**Stand van zaken (2026-11-26):**
- Het spel is speelbaar van begin tot eind: plannen (hotseat met fog of war) → afspelen met animatie → duels → winnaar → opnieuw.
- Tests: `npm test` (37 tests op planning, LOS, fog/ghosts, duels, winnen). In headless Chrome een volledige ronde met duel doorlopen zonder errors.
- Debug in de browserconsole: `cschess.state` (seed, units, lastSeen). Events per ronde staan ook in de console.
- Debug-panel (stap 8) in het zijpaneel: regels tweaken (vanaf volgende ronde), snelheid, fog/spiekmodus/zicht, seed, herhaling. Standaardwaarden blijven in `src/config.js`.
- Bom planten/defusen zit erin (stap 10, beslissing #17).
- Bot-tegenstander (stap 11, beslissing #18): bij een nieuwe partij kies je T, CT of hotseat.
- Pure logica: `map.js`, `state.js`, `planning.js`, `rules.js`, `los.js`, `rng.js`; tekenen `render.js`; invoer `input.js`; alles samen in `main.js`.

## Stap 0 – Projectskelet
- `index.html`, `style.css`, `src/main.js` met een leeg canvas.
- Starten met `npx serve .` en openen in de browser.
- **Klaar als:** je een leeg canvas ziet en geen console-errors.

## Stap 1 – Map en bord tekenen
- `src/maps/simple.js`: eigen map als string-array (T-spawn, CT-spawn, A, B, mid).
- `src/map.js`: parsen naar grid + spawnposities.
- `src/render.js`: tegels tekenen (vloer/muur), grid-lijnen.
- **Klaar als:** de map zichtbaar is op het canvas.

## Stap 2 – Units en game-state
- `src/state.js`: state aanmaken met 3 T- en 3 CT-units op hun spawns.
- `src/config.js`: alle tweakbare parameters.
- Units tekenen als gekleurde cirkels met label.
- **Klaar als:** 6 units op de juiste spawns staan.

## Stap 3 – Planfase
- `src/input.js`: unit selecteren, tegels klikken om pad te maken (max 4, alleen vloer, aaneengesloten), undo, "Klaar".
- Paden tekenen als stippellijn met stapnummers.
- **Klaar als:** je voor alle 3 units een pad kunt plannen en bevestigen.

## Stap 4 – Hotseat-flow
- Fase-state-machine in `main.js`: `plan_T → handover → plan_CT → handover → resolve`.
- Overdrachtscherm dat het bord afdekt.
- **Klaar als:** beide spelers na elkaar kunnen plannen zonder elkaars plan te zien.

## Stap 5 – Resolve: beweging + animatie
- `src/rules.js`: `resolveRound` met alleen beweging (tick-based), geeft `move`-events terug.
- Animatie: lerp per tick in `main.js`.
- **Klaar als:** alle units tegelijk stap voor stap over het bord lopen en daarna een nieuwe ronde start.

## Stap 6 – Line of sight + fog of war
- `src/los.js`: Bresenham-LOS en `visibleTiles`.
- Fog-overlay tijdens planning; ghosts op laatst geziene positie.
- Debug-toggle "toon alles".
- **Klaar als:** vijanden achter muren onzichtbaar zijn tijdens het plannen.

## Stap 7 – Duels en winnen
- `src/rng.js`: seedable RNG.
- Contact-check en duels in `resolveRound` (incl. zelfde vakje/kruisen, stilstand-bonus, volgorde op afstand).
- Duel-visualisatie: lijn tussen units + popup met kans en winnaar.
- Win-check, gelijkspel, rondelimiet, game-over-scherm met "opnieuw".
- `tests/run.js` (`npm test`) met de testscenario's uit [03-tech](03-tech.md).
- **Klaar als:** je een volledige partij tot winst kunt spelen.

## Stap 8 – Debug-panel
- Sliders/inputs voor range, maxSteps, holdBonus, fog, seed, rondelimiet.
- Eventueel een eventlog-paneel (tekst) van de laatste ronde.
- **Klaar als:** je parameters tijdens het spelen kunt aanpassen.

## Stap 9 – Eerste playtest
- Een paar potjes spelen met iemand anders.
- Bevindingen in [06-playtest-log](06-playtest-log.md), keuzes in [04-decisions](04-decisions.md).
- Op basis daarvan bepalen: tweaken, of door naar de volgende laag (wapens, objective, visuals).

## Stap 10 – Bom planten / objective
✅ Gebouwd op 2026-11-26; gemaakte keuzes in beslissing #17.
- T kan alleen planten op een bombsite (A of B), bijv. door een hele ronde stil te staan op de site.
- Na het planten heeft CT X rondes om te defusen (ook stilstaan op de bom), anders wint T.
- Win-condities uitbreiden: alle vijanden dood **of** bom ontploft/gedefused.
- Meldingen in het paneel: "Bom geplant op A", "CT defust…", "Nog N rondes".
- Open vragen: wie draagt de bom (één unit of iedere T)? Valt de bom bij een dode drager? Hoe lang planten/defusen duurt.
- **Klaar als:** CT niet meer kan winnen door alleen te wachten, en T een reden heeft om een site te pakken.

## Stap 11 – Bot-tegenstander
✅ Gebouwd op 2026-11-29; keuzes in beslissing #18.
- `src/bot.js`: `planBot(state, map, team, rng, mem)` vult paden/acties voor één team, met alleen eerlijke informatie.
- Modus kiezen bij een nieuwe partij; tegen de bot geen overdrachtsschermen.
- **Klaar als:** je in je eentje een potje kunt spelen en maar één kant ziet.

