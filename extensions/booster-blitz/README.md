# Booster Blitz and Pack Wars

Two of Wizards' minigames ([rules](https://magic.wizards.com/en/news/feature/magic-minigames-2020-09-14)). Both are a best of three between two players, with cards from packs that are opened as the match starts. The loser of a game goes first in the next.

**Booster Blitz.** Each player splits a pack into four piles of three cards, or two packs into three piles (Beyond Booster Blitz). Each game, each player's opponent picks one of their piles unseen, and it is their whole hand. Both have 5 life and unlimited mana.

**Pack Wars.** Each player plays a pack with three of each basic land, unseen.

| File | What it does |
| --- | --- |
| `main.mjs` | The program: opens packs, asks for piles, sets up each game and counts the match. |
| `src/piles.mjs` | Piles, and how Forge's AI makes its own. |
| `src/match.mjs` | The best of three. |
| `src/decks.mjs` | Decks made of opened cards. |

| Card | What it does |
| --- | --- |
| Booster Blitz (art: Mana Geyser, Martina Pilcerova) | The minigame's unlimited mana and its empty library. Its player doesn't lose unspent mana as steps and phases end (Upwelling's `UnspentMana`), and at the beginning of each step and main phase from upkeep to the end step, their pool is topped up to 100 of each colour and 100 colorless (`Count$ManaPool`). Since the mana stays, Forge doesn't warn about losing floating mana on every pass. Its player doesn't lose the game for drawing from an empty library. |

The minigame card says "unlimited mana" and leaves open how much an X can be: here it is what 100 of each colour pays for. A player may spend down to nothing in one step; the pool fills again at the start of the next.

## What a frontend gets

The questions have `data` for one that draws its own screen: `piles` has the cards to choose from, how many piles and their size; `pile` has `theirs`, the opponent's piles (a played one's card names, or null), and `mine`.
