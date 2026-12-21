# 01 – Concept

## Turn-based Counter-Strike boardgame

Een **tactische, simultane boardgame geïnspireerd op Counter-Strike**, waarin twee teams van (in eerste instantie) 3 units het tegen elkaar opnemen op maps in CS-stijl.

## Gameplay (oorspronkelijk idee)

- **Maps:** Counter-Strike-achtige maps, top-down met een grid-overlay.
  _Update: voor de demo gebruiken we een eigen simpele map in CS-stijl, zie [beslissingen](04-decisions.md)._
- **Units:** Beide teams beginnen met 3 poppetjes die strategisch over de map verdeeld worden.
- **Planning:** Beide spelers plannen tegelijkertijd hun moves. Iedere unit kan een beperkt aantal vakjes per ronde bewegen.
- **Resolve:** Zodra beide spelers klaar zijn, worden alle geplande bewegingen samen afgespeeld met animaties.
- **Combat:** Wanneer vijandelijke units met elkaar in contact komen, ontstaat een battle met een RNG-bepaalde winnaar.
  _Update: contact = line of sight binnen bereik, zie [demo-regels](02-demo-rules.md)._
- **Win condition:** Het team dat alle tegenstanders uitschakelt, wint.

## Visuele stijl (einddoel)

Een combinatie van:

- **Paper Mario / papercut:** platte, speelse papieren poppetjes en objecten.
- **Living chess:** een bordspel dat echt tot leven komt; units bewegen zelfstandig over het bord en vechten met elkaar.
- **Isometrisch / 2.5D:** schuin perspectief waarin je diepte en omgeving ziet, terwijl het bordgevoel behouden blijft.

## Technische aanpak

- Eerst een simpele **top-down webdemo** met HTML, CSS, JavaScript en Canvas.
- Geen game engine of framework.
- Eerst de gameplay testen; pas daarna investeren in animaties, art direction en de isometrische weergave.

## De kern

**Counter-Strike meets living chess.**

Niet de complexiteit van een tactical RPG, maar een toegankelijk, tactisch en visueel aantrekkelijk bordspel waarin **het voorspellen van de tegenstander** en **het gezamenlijk tot leven komen van het bord** centraal staan.
