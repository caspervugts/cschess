# 04 – Beslissingen

Log van keuzes die we onderweg maken. Nieuwe beslissingen onderaan toevoegen. Een beslissing terugdraaien = nieuwe entry die naar de oude verwijst.

Format: **#nr – titel** · datum · keuze · overwogen alternatieven · waarom.

---

### #1 – Hotseat voor de demo
**2026-11-24** · Twee spelers op één scherm, met een overdrachtscherm tussen de planbeurten.
**Alternatieven:** spelen tegen simpele AI; online 1v1 via WebSocket.
**Waarom:** snelste manier om de gameplay met echte mensen te testen. AI en online pas als het spel leuk blijkt.

### #2 – Combat via line of sight binnen bereik
**2026-11-24** · Een duel ontstaat zodra vijandelijke units elkaar zien binnen een vast bereik (start: 6 tegels). Muren blokkeren zicht. Zelfde vakje of door elkaar heen lopen = altijd duel.
**Alternatieven:** alleen contact op hetzelfde vakje (oorspronkelijk idee); beide als toggle.
**Waarom:** geeft veel meer CS-gevoel (hoeken, angles holden, peeken). **Later:** bereik per wapen (pistol kort, AWP lang).

### #3 – Fog of war tijdens planning
**2026-11-24** · Je ziet vijanden alleen als een eigen unit ze kan zien; laatst geziene positie als ghost.
**Alternatieven:** alles altijd zichtbaar (schaak-stijl).
**Waarom:** informatie is in CS cruciaal; voorspellen waar de vijand is wordt het kernspel.

### #4 – Resolve-animatie toont het hele bord
**2026-11-24** · Tijdens het afspelen zien beide spelers alles; daarna gaat de fog weer dicht.
**Alternatieven:** replay per speler apart vanuit eigen zicht.
**Waarom:** simpel bij hotseat, en samen kijken hoe het bord tot leven komt is juist het leuke moment.
**Let op:** hierdoor weet je na elke ronde waar iedereen staat; fog werkt dus vooral *binnen* een ronde. Testen in playtest of dat genoeg spanning geeft.

### #5 – Duel = RNG met modifiers
**2026-11-24** · Basis 50%, +15% voor wie stilstaat (angle holden), geclampt 10–90%, seedable RNG.
**Alternatieven:** puur 50/50; HP + schade per tick.
**Waarom:** beloont positioneel spel zonder veel balanceerwerk. Modifiers zijn makkelijk uit te breiden (afstand, wapens, dekking).

### #6 – Vaste bewegingsruimte per unit
**2026-11-24** · Max 4 tegels per unit per ronde, korter of stilstaan mag.
**Alternatieven:** gedeelde action points per team.
**Waarom:** simpel en makkelijk uit te leggen. Tweakbaar in debug-panel.

### #7 – Vaste spawns
**2026-11-24** · Units starten op vaste spawn-tegels (T vs CT).
**Alternatieven:** zelf (verborgen) plaatsen in spawnzone.
**Waarom:** direct spelen; plaatsen kan later als extra tactische laag.

### #8 – Eigen simpele map
**2026-11-24** · Zelfgemaakte map in CS-stijl (A-route, B-route, mid), geen echte CS-map-assets.
**Alternatieven:** radar-afbeelding van een bestaande CS-map met grid.
**Waarom:** sneller te maken en te tweaken, en geen afhankelijkheid van Valve-assets.

### #9 – Tech: vanilla JS + Canvas, logica los van rendering
**2026-11-24** · Geen engine/framework/build-stap. Regels als pure functies die events teruggeven.
**Waarom:** focus op gameplay; renderer later vervangbaar door papercut/isometrisch.

### #10 – Layout demo-map "Simple"
**2026-11-24** · 24×24 grid, tegels van 32 px. CT-spawn boven tussen A (rechts) en B (links), T-spawn onder. Routes: lange A, lange B, smalle mid, plus connectors mid→B en mid→A. Map als tekst in `src/maps/simple.js` (`#` muur, `.` vloer, `T`/`C` spawn, `a`/`b` site).
**Waarom:** klein genoeg om in een paar rondes contact te maken, met genoeg routes om de tegenstander te moeten voorspellen. Als tekst zodat je de map snel zelf kunt aanpassen.

### #11 – Paden plannen: orthogonaal, klik = kortste route
**2026-11-24** · Alleen orthogonale stappen. Klik je een bereikbare tegel, dan wordt automatisch de kortste route tot daar aan het pad geplakt (binnen de resterende stappen). Klik op een stap in het pad = inkorten; klik op de unit = pad wissen (stilstaan). Paden mogen over eigen units heen lopen; botsingen lossen we op in de resolve.
**Alternatieven:** elke stap los klikken; diagonaal toestaan.
**Waarom:** snel plannen met weinig klikken, maar je kunt nog steeds stap voor stap precies sturen. Diagonaal blijft een open vraag voor playtests.

### #12 – Bewegingsregels in de resolve
**2026-11-26** · Alle units zetten per tick tegelijk één stap. Teamgenoten kunnen niet op hetzelfde vakje eindigen: wie naar een vakje wil waar een teamgenoot blijft staan, wacht die tick (en probeert het de volgende tick opnieuw). Willen twee teamgenoten naar hetzelfde vakje, dan gaat de unit met het laagste nummer voor. Teamgenoten mogen wel door elkaar heen lopen. Vijanden blokkeren niet (contact wordt in stap 7 een duel). Stappen die aan het eind van de ronde over zijn, vervallen.
**Alternatieven:** units mogen stapelen; geblokkeerde unit verliest zijn hele pad.
**Waarom:** voorkomt rare stapels zonder dat je per ongeluk je hele plan kwijt bent als je achter een teamgenoot aan loopt.

### #13 – Details zicht en duels
**2026-11-26**
- **LOS:** Bresenham-lijn tussen tegelcentra, geblokkeerd door muren. Symmetrisch gemaakt: zicht als de lijn in minstens één richting vrij is (anders zou A B soms zien zonder andersom). Afstand Euclidisch, bereik 6.
- **Contact:** vijand in zicht binnen bereik, zelfde vakje, of door elkaar heen gelopen. Na elke tick; duels op afstand (dichtstbij eerst); een dode unit vecht niet meer. Beide duellisten stoppen hun pad.
- **Winkans:** 50%, +15% voor wie die tick stilstond (alleen als de ander bewoog), geclampt 10–90%.
- **Ghosts:** zicht wordt bijgewerkt na de beweging én na de duels. Een unit die sneuvelt "ziet" de schutter dus nog: zijn team krijgt een ghost op die plek. Ghost verdwijnt als je de plek weer ziet en de vijand er niet meer staat.
- **RNG:** elke partij een willekeurige seed (`config.seed = null`), per ronde een afgeleide RNG. Seed staat in de console, zodat je een partij kunt herhalen door hem in `config.js` te zetten.
- **Opmerking:** omdat zien = schieten, zie je tijdens het plannen in de praktijk nooit een levende vijand, alleen ghosts. Fog bepaalt dus vooral *wat je niet weet*. Checken in playtest of dat leuk is.

### #14 – Meer stappen in de openingsrondes
**2026-11-26** · Max stappen per ronde: **8** in ronde 1, **6** in ronde 2, daarna **4** (`config.stepsPerRound = [8, 6, 4]`, laatste waarde blijft gelden).
**Aanleiding:** eerste playtest: het begin duurde te lang voordat er contact was.
**Waarom:** snel naar de interessante posities, daarna weer kleine, tactische stappen.

### #15 – Leesbaarheid planfase
**2026-11-26** · Bereikbare tegels krijgen een vulling in teamkleur met een duidelijke rand om het hele gebied. Fog ligt alleen nog op vloertegels (grijze waas met arcering); muren krijgen geen fog.
**Aanleiding:** eerste playtest: bereik was onduidelijk, en in B-site leken er willekeurig donkere vakjes te zijn. Dat waren tegels in de fog (de oude, donkere fog leek op muur) plus het bewuste dekkingsblok op (3,3); A-site heeft er ook een op (20,3).

### #16 – Debug-panel
**2026-11-26** · Inklapbaar "Debug"-blok in het zijpaneel (`src/debug.js`):
- **Spelregels** (bereik, stappen per ronde, stilstand-bonus, rondelimiet): gaan pas in **vanaf de volgende ronde** (of bij een nieuwe partij), zodat een plan dat al gemaakt is niet ongeldig wordt. Het panel toont "geldt vanaf ronde N" zolang er iets klaarstaat.
- **Weergave** (animatiesnelheid, fog aan/uit, "toon alles"/spiekmodus, zicht van geselecteerde unit): direct actief, verandert niets aan het spel. Spiekmodus toont ook de paden van de tegenstander; de titel krijgt dan een 👁.
- **Partij:** seed zichtbaar; nieuwe partij met zelfgekozen of willekeurige seed; vorige ronde opnieuw afspelen (overal behalve op het overdrachtscherm).
- Sneltoetsen werken niet terwijl je in een veld typt of een knop focus heeft.
**Nog niet:** units verslepen (sandbox), bewust uitgesteld.

### #17 – Bom planten en defusen
**2026-11-26** · Bom toegevoegd (bouwstap 10). Keuzes voor de open vragen:
- **Geen drager:** elke levende T kan planten, zolang er nog geen bom ligt. (Een drager die de bom laat vallen is een idee voor later.)
- **Maar één T plant per ronde.** Kies je planten bij een tweede T, dan verhuist de plant-actie naar die unit (met melding). In de regels telt alleen de eerste plant-actie.
- **Planten:** T op een bombsite-tegel kiest "💣 Plant bom" (knop of P). De unit staat die hele ronde stil. Leeft hij aan het eind van de ronde en zat hij niet in een duel, dan ligt de bom op zijn vakje.
- **Defusen:** hetzelfde voor CT, staand op het vakje van de bom ("✂ Defuse").
- **Oorspronkelijke timer (vervangen door #24):** de bom ontploft aan het eind van ronde (plantronde + 3), dus CT heeft 3 rondes. Defusen in de ontploffingsronde telt nog.
- **Winnen:** defuse → CT; ontploft → T; alle CT dood → T; alle T dood vóór het planten → CT; **alle T dood ná het planten → CT moet nog defusen** (T slaat dan de planbeurt over); rondelimiet zonder geplante bom → **CT wint** (was: gelijkspel).
- De bom en de afteller zijn voor beide teams altijd zichtbaar, ook door de fog. Of een unit gaat planten of defusen, ziet alleen het eigen team tijdens het plannen.
- Debug-panel: bom aan/uit en bom-timer. Met de bom uit geldt weer: rondelimiet = gelijkspel.
**Waarom:** CT kan niet meer winnen door alleen te wachten, en T heeft een reden om een site te pakken. Planten en defusen kosten een ronde stilstaan, dus het is een gok: dek je hem af?

### #18 – Simpele bot als tegenstander
**2026-11-29** · Bij een nieuwe partij kies je: **speel als T**, **speel als CT** (tegen de bot) of **2 spelers (hotseat)**. Tegen de bot vallen de overdrachtsschermen weg; de bot plant direct na jouw "Klaar" en daarna wordt de ronde meteen afgespeeld (nog steeds met het hele bord zichtbaar, beslissing #4).
- **Eerlijk:** de bot ziet alleen wat zijn team mag weten: eigen units, eigen ghosts en de bom. Er is een test die controleert dat echte vijandposities zijn plan niet beïnvloeden.
- **T-bot:** kiest per partij een site, stuurt een vaste planter + escorts (soms één lurker naar de andere site), plant op de site en bewaakt de bom daarna.
- **CT-bot:** verdeelt zich 2–1 over de sites en houdt posities vast (stilstand-bonus). Schuift één unit door als er bij de zwakke site vijanden gezien zijn. Bom geplant → dichtstbijzijnde gaat defusen, de rest dekt.
- **Variatie:** willekeur in de gekozen site, posten en routes (per unit een vaste "voorkeursroute" via ruis in de padzoeker). De bot-RNG is afgeleid van de seed, dus een partij met dezelfde seed en dezelfde zetten speelt hetzelfde.
- Bot tegen bot (200 partijen): T 53% / CT 47%, gemiddeld 7,6 rondes, bom geplant in 50% van de partijen.
**Bewust simpel:** geen flanken, geen leren, geen lezen van jouw gedrag.

### #19 – Mist tijdens afspelen en herhalingen (vervangt #4)
**2026-12-21** · Tegen de bot geldt het zicht van je eigen team per stap. Bij hotseat kijken beide spelers samen alleen naar de contactmomenten. Ook tussen rondes blijven ongeziene eindposities geheim. Zo kun je niet vooraf tellen hoeveel tegenstanders een route volgen.

Hotseat dient alleen als lokale testmodus. De prioriteit ligt bij het perspectief van één speler per scherm.

### #20 – Kijkrichting en wapens
**2026-12-21** · Gekozen voor automatische looprichting met handmatig bijstellen op de bestemming en blinde hoeken. Elk team krijgt dezelfde drie wapens. De kegel van 90°, de vaste verdeling, het terugschieten en de kansmodifiers zijn voorlopige playtestkeuzes. Zie [spelregels](02-demo-rules.md#kijkrichting-en-wapens).

### #21 – Dekking en lokale overmacht
**2026-12-21** · Een open hoek geeft vooraan +10 procentpunt en één beschikbare helper geeft +15. De steun vervangt het afzonderlijke duel van de helper met datzelfde doel in die stap. De grens van 10–90% blijft gelden. Test vooral of de extra overlevingskans voor de voorste unit opweegt tegen het stoppen van de helper.

### #22 – Geluid, beweging en rook
Kies per paddeel een tempo. Eén renstap kost één punt en één sluipstap twee. Geluid geeft alleen een gebied aan. Het team van T krijgt één rookgranaat per partij en CT twee. De proefwaarden voor werpafstand, duur en gehoor staan in de [spelregels](02-demo-rules.md#rookgranaten).

### #23 – Presentatie en testmodus
Na proeven met 2.5D en isometrie blijft het bord voorlopig altijd in bovenaanzicht. Zo blijven de vakken tijdens het afspelen op dezelfde plek. Web Audio genereert de effecten lokaal. Naast Simple zijn Kade 7 en Kasbah beschikbaar. In de sandbox speel je beide kanten zonder mist of overdracht en kun je de stukken verslepen.


### #24 – Retake na de plant
De langste kortste routes van B naar A zijn 27 tegels op Simple, 25 op Kade 7 en 26 op Kasbah. De oude timer liet maar acht stappen over voor de rotatie. Met vijf rondes en een optionele CT-sprint van 10, 8 en 6 stappen kan CT maximaal 28 tegels afleggen vóór de defuseronde. Geluid en −15 procentpunt duelkans maken sprinten riskant. Test vooral of T nog genoeg tijd heeft om een hinderlaag te leggen.
