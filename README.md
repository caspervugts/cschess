# CS Chess

**Counter-Strike meets living chess.** Een tactisch, simultaan bordspel: twee teams van 3 units plannen tegelijk hun zetten, waarna het bord tot leven komt en alle bewegingen samen worden afgespeeld. Units die elkaar zien gaan het duel aan. Het team dat als laatste overblijft wint.

Kies **Simple**, **Kade 7** of **Kasbah** en speel tegen de bot, met twee spelers op één scherm of in de sandbox. Het bord blijft tijdens plannen, afspelen en herhalingen in bovenaanzicht.

In **Sandbox** sleep je beide teams naar vrije vloervakken. Kies **Plannen**, plan T en daarna CT en speel de opstelling af. Met **Herstel** zet je de beginopstelling terug. In de sandbox zijn beide teams zichtbaar. Gebruik een partij tegen de bot om de mist en hoorbare voetstappen vanuit één kant te testen.

## Online 1 tegen 1

Kies een kaart en klik op **Online 1 tegen 1 → Partij maken · T**. Stuur de uitnodiging naar je tegenstander. Die kiest **Meedoen · CT** en stuurt de antwoordcode terug. Plak die code en klik op **Verbinden**. Laat beide vensters open.

Zie [online spelen, hosting en beperkingen](docs/11-online-pvp.md). Je kunt de game ook in twee vensters op dezelfde computer testen.

## Documentatie

| Document | Inhoud |
|---|---|
| [01 – Concept](docs/01-concept.md) | Het oorspronkelijke idee en de visie |
| [02 – Demo-regels](docs/02-demo-rules.md) | Concrete spelregels van demo v0 |
| [03 – Techniek](docs/03-tech.md) | Technische opzet van de demo |
| [04 – Beslissingen](docs/04-decisions.md) | Log van keuzes die we onderweg maken |
| [05 – Roadmap & ideeën](docs/05-roadmap-ideas.md) | Wat er na de demo kan komen |
| [06 – Playtest-log](docs/06-playtest-log.md) | Bevindingen uit playtests |
| [07 – Bouwstappen](docs/07-build-steps.md) | Stappenplan om de demo te bouwen |
| [08 – Tactiek](docs/08-tactiek.md) | Kijkrichting, wapens, geluid, granaten en duelkansen |
| [09 – Duelregie](docs/09-duelregie.md) | Camerawerk en animatie tijdens duels |

## Openstaande ideeën

- [Economie en meerdere rondes per partij](docs/10-economie.md)
- [Mobiele verbeteringen](docs/05-roadmap-ideas.md#mobiel)

## Demo starten

In deze map:

```sh
npx serve .            # of: python3 -m http.server 8000
```

Open daarna de getoonde URL (bijv. http://localhost:3000 of http://localhost:8000). Een lokale server is nodig omdat de code ES-modules gebruikt; `index.html` direct openen via `file://` werkt niet.
