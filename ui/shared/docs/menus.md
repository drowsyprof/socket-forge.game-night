# Menus

Where each game goes in the menus outside a game. The tree is `menuTree` and `MAIN_MENU` in `src/menus/menu.js`; every menu skin draws the same tree.

## Terms

Each game has these traits. They are independent of each other.

| Trait | Question | Values |
| --- | --- | --- |
| Deck rules | What deck may you bring? | None (Open), a Constructed format, a Commander format |
| Deck source | Where does the deck come from? | Your own, built at the table (Limited), supplied (Momir, boxes, challenge decks, the Horde) |
| Play rules | Does the game play differently? | No, added pieces (planes, schemes, avatars), changed rules (Momir, a shared pile), hidden roles or secret goals |
| Table | Who plays against whom? | One on one, free-for-all, teams, one against many, everyone against a deck that plays itself |
| Series | How many games? | One game or match, an event (Swiss, elimination, round robin), a gauntlet |
| Origin | Who made it? | Forge, Wizards, another author, us |

- A **deck format** changes only deck rules: Pauper, Pioneer, Brawl, Pendragon, Creature Feature.
- A **variant** changes the play rules or the table, and takes decks from some deck format: Planechase, Archenemy, Two-Headed Giant, Treachery.
- **Constructed** and **Commander** are the two families of deck formats. The Comprehensive Rules list Commander as a casual variant (903); we give it its own branch because players look for it first.

## Where a game goes

Take the first rule that fits.

1. The deck is built at the table: **Limited**. What is drafted (a set, a cube, a Commander set) is the draft lobby's choice, not a tile. A way of drafting with its own table, such as Winston, is a tile.
2. It changes only deck rules: its family, **Constructed** or **Commander**. Pauper goes under Constructed, Pauper Commander under Commander.
3. Everyone plays against a deck that plays itself: **Challenges**. Horde and Wizards' challenge decks go here.
4. It changes the play rules or the table: **Variants**. Party games (hidden roles, secret targets, a shared library) are a branch inside Variants.

Other rules:

- **Commander test.** If a variant only accepts Commander decks, its Commander version goes inside the variant's tile: Planechase opens Planechase and Planechase Commander. If Commander decks change how the variant plays, the version goes under Commander.
- **Seating.** One on one and free-for-all are the lobby's seats, not tiles. A seating that changes the rules (Two-Headed Giant, Team vs. Team, Emperor, Grand Melee) is a variant.
- **Decks.** A deck says which formats it is for. A format's lobby shows only the decks marked for it. Open is the exception: it is Constructed's own deck rules (60 cards or more, four copies at most), no deck is marked for it, and it shows every deck that meets them, marked for any format or none. A variant has no deck format of its own: it takes the decks of the format it is played with. Planechase Commander, Two-Headed Giant Commander and the other Commander versions show decks marked for Commander; a Pendragon deck shows only under Pendragon.
- **Kitchen Table** is the one game with no rules: any deck of either kind, unchecked, at any table. It sits directly under Play, after the branches.
- **Origin is a tag.** "Forge", "Our format" and "Our box" go on the tile, never decide its place.
- **Forge first.** Every mode and format Forge has gets a tile. A game we plan but can't play yet gets a placeholder tile with `soon` and a `lock` saying what it waits on.
- **Branches.** Add a level only when it holds about four tiles or more, or when one game has several versions (Planechase, Archenemy, BANG!).

## The tree

```
Main menu (opens on Campaign; the card fan wraps around)
├─ Campaign      Adventure · Quest · Planar Conquest · Gauntlet · Commander Gauntlet
├─ Play
│  ├─ Constructed  Open · Standard · Pioneer · Historic · Modern · Premodern · Legacy · Vintage · Pauper · Creature Feature
│  ├─ Limited      Draft · Sealed · Winston Draft · Jumpstart · Minigames ▸ · Saved Pools
│  ├─ Commander    Commander · Duel Commander · Brawl · Oathbreaker · Tiny Leaders · PreDH · Pauper Commander · Pendragon
│  ├─ Variants     Planechase ▸ · Archenemy ▸ · Vanguard · Momir ▸ · Two-Headed Giant ▸ · Team vs. Team ▸ · Emperor · Grand Melee · Party Games ▸
│  │               Party Games: Kingdoms · Treachery · BANG! Magic ▸ · Hitmen · Pile o' Magic
│  ├─ Challenges   Horde ▸ (Horde · Raid · Horde Cube) · Face the Hydra · Defeat a God · Battle the Horde · Hunted by Garruk
│  ├─ Events       (one tile: a lobby of the kind `tournament`)
│  └─ Kitchen Table  (one tile: no rules)
├─ Join a game
├─ Puzzles
├─ Manage Decks
├─ Game Records
└─ Options
```

Gauntlet is a solo run against Forge AI that you save and come back to, so it stays in Campaign. An event is for people and Forge AI, so it is under Play. The menus say "event" for what Socket Forge calls a tournament; Swiss, elimination and round robin are kinds of it. Its lobby has the choice of format, and the admin's list of events to go on with. A draft needs no choice about an event beforehand: the lobby asks its leader once every deck is built and saved (`src/drafts/draftEnd.js`). Puzzles are set positions with one solution, not an opponent, so they stay on the main menu.

## Descriptions

- A branch's line names what is inside it: "Duel Commander, Brawl, Oathbreaker, Tiny Leaders and more".
- A game's line says what differs from normal Magic: "Teams of two share a life total and take their turns together".
- A click opens a tile. Under the pointer or in focus, its description shows below, and a tile that can't open says there what it waits on.
- `DETAILS` in `src/menus/menu.js` gives each tile's players and a longer description of how it plays. Every game and branch has one (`test/menu.test.mjs` checks).

## While Forge loads

The server lets people in before its Forge has loaded, which takes many seconds, so the menus are there at once. `openMenu` in `src/menus/navigation.js` is the one place that asks whether Forge is ready. An entry that needs it shows `ForgeLoading.vue` until then, and opens by itself. A new screen counts as one that needs Forge. If it doesn't, add it to `WITHOUT_FORGE` there.
