# 02 – Spelregels demo v0

Doel van de demo: **testen of de kernloop leuk is** — geheim plannen, voorspellen wat de ander doet, en samen zien hoe het bord tot leven komt. De waarden zijn bedoeld voor playtests. Een deel is via het debugpaneel aan te passen.

## Opzet

| Onderdeel | Waarde v0 |
|---|---|
| Spelers | Solo tegen de bot, hotseat of sandbox |
| Teams | T en CT, elk 3 units |
| Bord | ~24×24 tegels, tegeltypes: **vloer** en **muur** |
| Map | Simple, Kade 7 of Kasbah |
| Start | Vaste spawn-tegels per team |
| Beweging | Max **8** punten in ronde 1, **6** in ronde 2, daarna **4** per unit per ronde |
| Zicht/schietbereik | 90° vooruit, SMG 4, Rifle 6, Sniper 10 tegels. Muren blokkeren zicht |
| Rondelimiet | 15 rondes, daarna CT-winst zonder geplante bom of gelijkspel als de bomregel uitstaat |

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

Witte stippen geven mogelijke stappen aan. Beweeg de muis over een stip om de route te bekijken. Witte nummers zijn een voorbeeld, donkere nummers zijn al gepland. Andere routes zijn gestippeld. Met **Zicht en steun tonen** kun je de groene en gele markeringen uitzetten. De mist blijft actief.

- Klik een unit, klik daarna tegels om een pad te leggen (max 8/6/4 punten afhankelijk van de ronde, alleen over vloer).
- Stappen zijn orthogonaal (boven/onder/links/rechts). _Diagonaal is een open vraag, zie [05](05-roadmap-ideas.md)._
- Geen pad = de unit **blijft staan** ("angle holden").
- Undo per stap, en een knop "Klaar" om het plan te bevestigen.

## Rennen, sluipen en luisteren

Kies vóór ieder deel van het pad **Ren** of **Sluip**. Eerdere stappen houden hun tempo. Een renstap kost één punt en één tick. Een sluipstap kost twee punten en twee ticks. De unit verplaatst zich op de tweede tick. Beide ticks tellen als beweging bij een duel. Een turquoise streep onder het stapnummer markeert een sluipstap.

Een rennende vijand buiten beeld is hoorbaar binnen vijf tegels, of drie als een muur de zichtlijn onderbreekt. Een gouden geluidsgolf geeft het midden van een gebied van 4×4 tegels aan. Per gebied en tick krijg je één signaal, ook bij meerdere lopers. Sluipen is stil. De bot krijgt dezelfde grove gebieden. De gedeelde hotseatweergave toont alleen contacten.

## Rookgranaten

T heeft één rookgranaat en CT twee per partij. **Rook** toont mogelijke doelen in paars. Kies een vloervak binnen vijf tegels zonder muur op de werplijn. De worp vervangt het pad voor deze ronde. Klik nogmaals op **Rook** om te annuleren.

Rook verschijnt vóór de eerste beweging. De wolk bestrijkt maximaal 3×3 vakken en blijft liggen gedurende de werpronde en de volgende ronde. Je kunt door rook lopen. Rook blokkeert zicht, ook vanuit of naar een rookvak. Op dezelfde tegel en bij het wisselen van vakken blijft een duel mogelijk. Beide teams zien de rook, de werper blijft geheim. Geplande eigen rook telt mee in het zichtvoorbeeld.

## Fog of war

- Je team deelt het zicht van alle levende units binnen hun zichtkegel en wapenbereik. Muren blokkeren zicht.
- Vijanden buiten zicht zijn onzichtbaar; hun **laatst geziene positie** wordt als vage "ghost" getoond.
- Tegen de bot zie je je eigen bewegingen en verschijnen tegenstanders pas bij zicht. Vijandelijke paden blijven geheim. Bij hotseat zie je samen alleen contacttegels en duels. Dit geldt ook voor herhalingen.

## Resolve (tick-based, simultaan)

Een ronde bestaat uit evenveel ticks als het max aantal stappen van die ronde (8, 6, daarna 4). Per tick:

1. **Beweging** – alle levende units zetten tegelijk één stap van hun pad (units zonder resterende stappen staan stil).
2. **Contact-check** – bepaal alle paren vijandelijke units die waarvan minstens één de ander ziet.
   Units die op hetzelfde vakje eindigen of door elkaar heen lopen (vakjes wisselen) zijn altijd in contact.
3. **Duels** – elk paar vecht een duel uit (zie hieronder). Units in een duel **stoppen** met hun pad.
4. **Doden verwijderen** – verliezers vallen af en doen niet meer mee in volgende duels/ticks.

Volgorde bij een unit die meerdere vijanden ziet: duels worden afgehandeld op volgorde van afstand (dichtstbij eerst). Een dode unit vecht niet meer.

## Kijkrichting en wapens

Een unit kijkt tijdens het lopen in de richting van de stap. Met **Auto** houdt hij de laatste richting vast. De pijlen stellen een richting bij aankomst in. Zonder pad draait hij bij de eerste stap. Een eerder duel stopt de route en annuleert de geplande draai. De groene vakjes tonen het verwachte zicht vanaf de bestemming zonder vijanden te onthullen.

De zichtkegel is 90° inclusief diagonalen. Eén waarnemer is genoeg voor een duel. Wie beschoten wordt kan reageren, ook vanuit een blinde hoek. Het schot onthult beide contacttegels.

| Unit | Wapen | Bereik | Aanpassing in procentpunten |
|---|---|---:|---|
| 1 | Rifle | 6 | Geen |
| 2 | SMG | 4 | +15 tijdens bewegen |
| 3 | Sniper | 10 | +10 bij stilstaan, −15 tijdens bewegen |

Buiten het eigen bereik geldt bij terugschieten −20 in plaats van de normale wapenbonus. Het debugbereik schaalt alle drie de wapens naar verhouding.

## Duel

- Basiswinkans: **50%**.
- **Stilstand-bonus**: +15% voor de unit die deze tick niet bewoog ("angle holden"). Bewegen beide of staan beide stil, dan heft het elkaar op.
- Een schutter op de flank krijgt +10 procentpunt en in de rug +20. Exact diagonale aanvallen tellen als flank. Op dezelfde tegel geldt geen richtingsbonus. De voordelen van beide deelnemers worden tegen elkaar weggestreept.
- Kans wordt geclampt tussen 10% en 90%. RNG is **seedable**, zodat partijen reproduceerbaar zijn.
- Verliezer is uitgeschakeld.

### Hoekdekking en steun

- **Hoekdekking (+10 procentpunt)** Je staat naast een muur of kist. Het vak vóór je en het vak schuin vóór je aan die kant zijn open. Je krijgt de bonus tegen een tegenstander recht in de voorste sector op meer dan één tegel afstand. De diagonale grens telt als flank. Het paneel toont de dekking voor je geplande eindpositie.
- **Steun (+15 procentpunt)** Beide schutters moeten het doel zelf zien en binnen wapenbereik hebben. De dichtstbijzijnde beschikbare teamgenoot helpt. Een helper moet leven, mag die stap nog niet gevochten of geholpen hebben en mag niet planten of defusen. Een unit op de tegel van het doel vecht zelf. Per kant telt maximaal één helper.
- De helper stopt zijn route. Hij krijgt die stap geen extra duel tegen hetzelfde doel. Bij volgend contact in een latere stap is een nieuw duel mogelijk.
- **Geel** markeert waar je geplande zicht en dat van een teamgenoot overlappen. Dit is een voorspelling op basis van eindposities. Tijdens de ronde tellen de posities en kijkrichtingen op de daadwerkelijke stap.
- **Verloop** toont per kant de kans en alle bijdragen in procentpunten. De naam en locatie van een helper blijven geheim. Bij twee stilstaande rifles die elkaar frontaal zien, geven dekking en steun samen 75% tegen 25%.

## Bom

- Elke levende T op een **bombsite-tegel** (A of B) kan "💣 Plant bom" kiezen. De unit staat die ronde stil. Er kan maar **één T per ronde** planten.
- Leeft hij aan het eind van de ronde en zat hij niet in een duel, dan ligt de bom op dat vakje.
- De bom ontploft aan het eind van de **5e ronde na het planten**. Beide teams zien de bom en de afteller.
- CT op het vakje van de bom kan "✂ Defuse" kiezen: ook een ronde stilstaan, ook onderbroken door een duel.

### Retake

Beide teams krijgen na de plant normaal vier punten per unit. CT kan per unit en per ronde **Sprint** kiezen voor de hele route. Vanaf de eerste ronde na het planten zijn de sprintlimieten 10, 8 en 6 stappen. De laatste twee rondes gelden de normale vier punten. Defusen kost nog steeds een volledige ronde en mag in de laatste ronde.

- Een sprinter is buiten beeld hoorbaar tot acht tegels op open terrein of vijf achter een muur. De tegenstander hoort alleen de gebruikelijke geluidszone.
- Sprinten geeft die ronde −15 procentpunt in elk duel, ook als de route al is afgelegd. Zonder geplande beweging geldt geen straf. De uiteindelijke winkans blijft begrensd op 10–90%.
- Een sprint bevat geen sluipstappen. Rook gooien of defusen vervangt de sprint. Om terug te schakelen naar lopen moet de route binnen het gewone budget passen.
- De CT-bot sprint voor routes die langer zijn dan het normale budget. Na uitschakeling van de laatste T kunnen de overgebleven CT’s hun route nog afmaken.

## Winnen

- Bom gedefused → **CT** wint.
- Bom ontploft → **T** wint.
- Alle CT uitgeschakeld → **T** wint.
- Alle T uitgeschakeld vóór het planten → **CT** wint. Ligt de bom al, dan moet CT hem nog defusen.
- Rondelimiet (15) bereikt zonder geplante bom → **CT** wint. (Met de bom uitgeschakeld in het debug-panel: gelijkspel.)

## Debug-panel

Live aanpasbaar: bereik, max stappen, stilstand-bonus, fog aan/uit, "toon alles", RNG-seed, rondelimiet.
