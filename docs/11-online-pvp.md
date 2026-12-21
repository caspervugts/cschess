# Online 1 tegen 1

Twee mensen spelen tegelijk op eigen apparaten. De host kiest de kaart. Beide spelers gebruiken dezelfde versie van CS Chess met de standaardregels en beperkt zicht.

## Verbinden

1. De host kiest een kaart, opent **Online 1 tegen 1** en klikt op **Partij maken · T**.
2. De host deelt de uitnodiging privé en laat het venster open. Op HTTPS is dit een link. Bij HTTP openen beide spelers eerst het spel en delen ze een code.
3. De tweede speler opent de link of plakt de code in **Online 1 tegen 1**, klikt op **Meedoen · CT** en stuurt de antwoordcode terug.
4. De host plakt de antwoordcode en klikt op **Verbinden**. Gebruik voor elke partij een nieuwe uitnodiging.
5. Beide spelers plannen en klikken op **Klaar**. Na de animatie kiest ieder **Volgende ronde**.

## Waar draait het spel?

- Voor een test op één computer kun je dezelfde URL in twee vensters openen. Binnen hetzelfde browserprofiel gebruikt de game dan BroadcastChannel.
- Op twee apparaten moet de spelpagina voor allebei bereikbaar zijn. Een localhost-adres werkt alleen op het apparaat dat de pagina serveert.
- Voor GitHub Pages kun je de inhoud van het uitgepakte spelpakket in de hoofdmap van een aparte Pages-branch plaatsen. Houd de map src naast index.html. De andere speler hoeft alleen de gepubliceerde link te openen.

## Wat de browsers uitwisselen

De uitnodiging en het antwoord bevatten WebRTC-verbindingsgegevens. Op HTTPS staat de uitnodiging achter het hekje in de link. De browsers gebruiken Google STUN om netwerkadressen te vinden. Deel de gegevens alleen met je tegenstander.

Tussen apparaten lopen de zetten via een rechtstreeks WebRTC-datakanaal. Beide kanten gebruiken dezelfde kaart en dezelfde startwaarde voor de toevalsgenerator. Eerst sturen ze alleen een klaarbericht. Zodra beide plannen vaststaan, wisselen ze bevelen uit en berekenen ze de ronde lokaal. De interface toont alleen het eigen zicht. Beide apparaten beschikken wel over de volledige spelstand. Speel daarom met iemand die je vertrouwt.

## Beperkingen en TODO

- [ ] Hervatten na een verbroken verbinding. Nu beëindigt verversen of teruggaan naar het menu de sessie.
- [ ] Een optionele TURN-relay voor netwerken die directe verbindingen blokkeren. Probeer bij mislukte verbinding een ander netwerk en een nieuwe uitnodiging.
- [ ] Beslissen of een tijdslimiet per beurt wenselijk is.
