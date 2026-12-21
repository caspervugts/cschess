# 02 – Spelregels demo v0

Doel van de demo: **testen of de kernloop leuk is** — geheim plannen, voorspellen wat de ander doet, en samen zien hoe het bord tot leven komt. Alle getallen hieronder zijn startwaarden en via het debug-panel aan te passen.

## Opzet

| Onderdeel | Waarde v0 |
|---|---|
| Spelers | 2, hotseat op één scherm |
| Teams | T en CT, elk 3 units |
| Bord | ~24×24 tegels, tegeltypes: **vloer** en **muur** |
| Map | Eigen simpele map: T-spawn, CT-spawn, A-route, B-route, mid |
| Start | Vaste spawn-tegels per team |
| Beweging | Max **8** tegels in ronde 1, **6** in ronde 2, daarna **4** per unit per ronde |
| Zicht/schietbereik | **6 tegels**, muren blokkeren zicht |
| Rondelimiet | 15 rondes, daarna gelijkspel |

## Ronde-flow

```
Plan T  →  overdrachtscherm  →  Plan CT  →  overdrachtscherm  →  Resolve (samen kijken)  →  win-check  →  volgende ronde
```

1. **Plan T** – speler T plant de paden van zijn units. Het scherm van CT is niet zichtbaar.
2. **Overdracht** – een neutraal scherm ("Geef de muis aan CT"), zodat je niets van elkaars plan ziet.
3. **Plan CT** – idem voor CT.
4. **Resolve** – alle bewegingen worden tegelijk uitgevoerd. Op een gedeeld scherm bekijk je samen alleen de duels.
5. **Win-check** – de mist blijft actief tot de volgende ronde of het einde van de partij.

## Planfase

- Klik een unit, klik daarna tegels om een pad te leggen (max 8/6/4 stappen afhankelijk van de ronde, alleen over vloer).
- Stappen zijn orthogonaal (boven/onder/links/rechts). _Diagonaal is een open vraag, zie [05](05-roadmap-ideas.md)._
- Geen pad = de unit **blijft staan** ("angle holden").
- Undo per stap, en een knop "Klaar" om het plan te bevestigen.

## Fog of war

- Je ziet alleen tegels die minstens één eigen unit kan zien (binnen bereik én niet achter een muur).
- Vijanden buiten zicht zijn onzichtbaar; hun **laatst geziene positie** wordt als vage "ghost" getoond.
- Tegen de bot zie je je eigen bewegingen en verschijnen tegenstanders pas bij zicht. Vijandelijke paden blijven geheim. Bij hotseat zie je samen alleen contacttegels en duels. Dit geldt ook voor herhalingen.

## Resolve (tick-based, simultaan)

Een ronde bestaat uit evenveel ticks als het max aantal stappen van die ronde (8, 6, daarna 4). Per tick:

1. **Beweging** – alle levende units zetten tegelijk één stap van hun pad (units zonder resterende stappen staan stil).
2. **Contact-check** – bepaal alle paren vijandelijke units die elkaar zien (line of sight en afstand ≤ bereik).
   Units die op hetzelfde vakje eindigen of door elkaar heen lopen (vakjes wisselen) zijn altijd in contact.
3. **Duels** – elk paar vecht een duel uit (zie hieronder). Units in een duel **stoppen** met hun pad.
4. **Doden verwijderen** – verliezers vallen af en doen niet meer mee in volgende duels/ticks.

Volgorde bij een unit die meerdere vijanden ziet: duels worden afgehandeld op volgorde van afstand (dichtstbij eerst). Een dode unit vecht niet meer.

## Duel

- Basiswinkans: **50%**.
- **Stilstand-bonus**: +15% voor de unit die deze tick niet bewoog ("angle holden"). Bewegen beide of staan beide stil, dan heft het elkaar op.
- _Optioneel later_: afstandsmodifier (dichterbij = gunstiger voor bepaalde wapens).
- Kans wordt geclampt tussen 10% en 90%. RNG is **seedable**, zodat partijen reproduceerbaar zijn.
- Verliezer is uitgeschakeld.

## Bom

- Elke levende T op een **bombsite-tegel** (A of B) kan "💣 Plant bom" kiezen. De unit staat die ronde stil. Er kan maar **één T per ronde** planten.
- Leeft hij aan het eind van de ronde en zat hij niet in een duel, dan ligt de bom op dat vakje.
- De bom ontploft aan het eind van de **3e ronde na het planten**. Beide teams zien de bom en de afteller.
- CT op het vakje van de bom kan "✂ Defuse" kiezen: ook een ronde stilstaan, ook onderbroken door een duel.

## Winnen

- Bom gedefused → **CT** wint.
- Bom ontploft → **T** wint.
- Alle CT uitgeschakeld → **T** wint.
- Alle T uitgeschakeld vóór het planten → **CT** wint. Ligt de bom al, dan moet CT hem nog defusen.
- Rondelimiet (15) bereikt zonder geplante bom → **CT** wint. (Met de bom uitgeschakeld in het debug-panel: gelijkspel.)

## Debug-panel

Live aanpasbaar: bereik, max stappen, stilstand-bonus, fog aan/uit, "toon alles", RNG-seed, rondelimiet.
