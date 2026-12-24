# Formats

Three formats that Forge doesn't have, and decks for these and for some of Forge's own.

- **Creature Feature**, ours: [its rules](docs/creature-feature.md).
- **Pauper Commander**, by the rules of PDH Home Base.
- **Pendragon**, by the rules of its authors.

| File | What it does |
| --- | --- |
| `main.mjs` | The program: refuses decks that a format doesn't allow, and sets the starting life. |
| `src/rules.mjs`, `src/cardFacts.mjs` | Every format's deck rules, and what they read of a card. |
| `src/judge.mjs` | Judges a deck by them, from what Socket Forge says of it. |
| `src/tags.mjs` | What our tags in a deck mean: its formats, authors, sources and token pictures. |
| `src/precons.mjs`, `scripts/check-precons.mjs` | Our standards for the decks in `decks/`, and the check of them. |

All three can be played in a tournament (`tournaments` in `extension.json`). The program gets each match ready as it does a game.

Game Night's UI and the other extensions import these modules, so a rule is written once.
