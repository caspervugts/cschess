# Online 1 tegen 1

Twee mensen spelen tegelijk op eigen apparaten. De host kiest de kaart. Beide spelers gebruiken dezelfde versie van CS Chess met de standaardregels en beperkt zicht.

## Verbinden

1. Kies een kaart en open **Online 1 tegen 1 → Uitnodigingslink maken · T**.
2. Tik op **Delen** als je browser dit ondersteunt of kies **Kopiëren**. Stuur de link privé en keer meteen terug naar de open spelpagina.
3. De gast opent de link en speelt automatisch als CT. De host speelt als T. De link is alleen bedoeld voor deze partij en werkt zolang de host op een speler wacht.
4. Beide spelers plannen en klikken op **Klaar**. Na de animatie kiest ieder **Volgende ronde**.

### Met codes spelen

Als PeerJS Cloud onbereikbaar is, kies dan allebei **Met codes spelen**. De host kiest **Partij maken met code · T** en deelt de lange uitnodiging. De gast plakt die, kiest **Meedoen · CT** en stuurt een antwoordcode terug. De host plakt het antwoord en kiest **Verbinden**.

## Waar draait het spel?

- Voor een test op één computer kun je dezelfde URL in twee vensters openen. Kies voor deze test de handmatige codes. Binnen hetzelfde browserprofiel gebruikt die optie BroadcastChannel.
- Op twee apparaten moet de spelpagina voor allebei bereikbaar zijn. Een localhost-adres werkt alleen op het apparaat dat de pagina serveert.
- Voor GitHub Pages kun je de inhoud van het uitgepakte spelpakket in de hoofdmap van een aparte Pages-branch plaatsen. Houd de map src naast index.html. De andere speler hoeft alleen de gepubliceerde link te openen.

## Wat de browsers uitwisselen

Bij een directe uitnodiging staat een willekeurige sessienaam achter `#play=`. Iedereen met de link kan de vrije plek innemen. [PeerJS Cloud](https://peerjs.com/docs/) verzorgt de signalering. Zodra het datakanaal open is, verbreken de browsers de verbinding met de dienst. De PeerJS-client (1.5.5) staat met de MIT-licentie in `src/vendor`.

Bij handmatige koppeling bevatten de codes de WebRTC-verbindingsgegevens. De browsers gebruiken Google STUN om netwerkadressen te vinden. Deel de gegevens alleen met je tegenstander.

Tussen apparaten lopen de zetten via een rechtstreeks WebRTC-datakanaal. Beide kanten gebruiken dezelfde kaart en dezelfde startwaarde voor de toevalsgenerator. Eerst sturen ze alleen een klaarbericht. Zodra beide plannen vaststaan, wisselen ze bevelen uit en berekenen ze de ronde lokaal. De interface toont alleen het eigen zicht. Beide apparaten beschikken wel over de volledige spelstand. Speel daarom met iemand die je vertrouwt.

## Beperkingen en TODO

- [ ] Hervatten na een verbroken verbinding. Nu beëindigt verversen of teruggaan naar het menu de sessie.
- [ ] Een optionele TURN-relay voor netwerken die directe verbindingen blokkeren. Probeer bij mislukte verbinding een ander netwerk en een nieuwe uitnodiging.
- [ ] Beslissen of een tijdslimiet per beurt wenselijk is.
