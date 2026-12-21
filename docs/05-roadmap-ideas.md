# 05 – Roadmap & ideeën

## Open vragen voor de demo

- Diagonaal bewegen toestaan? (v0: nee, alleen orthogonaal)
- Afstand: Euclidisch of Chebyshev voor bereik/zicht?
- Is de stilstand-bonus van 15% te sterk (iedereen gaat kamperen)?
- Geeft fog genoeg spanning nu de resolve alles laat zien (zie beslissing #4)?
- Moet een unit die een duel wint ook stoppen, of mag hij doorlopen?
- Hoe lang moet een ronde duren voor het leuk blijft (ticks, animatiesnelheid)?

## Na de demo (als de kern leuk is)

### Gameplay
- **Wapens met eigen bereik en winkans:** pistol (kort), SMG, rifle, AWP (lang, sterk op afstand, zwak dichtbij).
- **Economie:** geld per ronde, wapens kopen tussen rondes.
- ~~**Objective:** bom planten/defusen op A of B~~ → gebouwd (beslissing #17). Later: bomdrager die de bom kan laten vallen; planten/defusen in meerdere stappen.
- **Dekking:** halfhoge tegels die winkans beïnvloeden.
- **Utility:** smoke (blokkeert LOS), flash (verlaagt winkans), molotov (blokkeert tegels).
- **Facing/kijkrichting:** units zien alleen in een kegel; "angle holden" wordt een echte actie.
- **Meer units** (5v5) en best-of-X rondes zoals in CS.
- Zelf units plaatsen in spawnzone.

### Spelers
- Simpele AI-tegenstander om solo te testen.
- Online 1v1 (WebSocket), met plannen echt verborgen en replay per speler.

### Visueel
- Papercut-stijl poppetjes en objecten (Paper Mario-gevoel).
- "Living chess": units lopen zelfstandig, korte vecht-animaties.
- Isometrische / 2.5D renderer bovenop dezelfde regels.
- Geluid en kleine effecten (muzzle flash, papier-fladderen bij doodgaan).
