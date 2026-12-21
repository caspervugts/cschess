# CS Chess

**Counter-Strike meets living chess.** Een tactisch, simultaan bordspel: twee teams van 3 units plannen tegelijk hun zetten, waarna het bord tot leven komt en alle bewegingen samen worden afgespeeld. Units die elkaar zien gaan het duel aan. Het team dat als laatste overblijft wint.

Op dit moment werken we aan een **gameplay-demo**: top-down, simpele visuals, alleen om te testen of het spel leuk is.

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

## Demo starten

In deze map:

```sh
npx serve .            # of: python3 -m http.server 8000
```

Open daarna de getoonde URL (bijv. http://localhost:3000 of http://localhost:8000). Een lokale server is nodig omdat de code ES-modules gebruikt; `index.html` direct openen via `file://` werkt niet.
