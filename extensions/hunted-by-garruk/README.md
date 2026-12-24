# Hunted by Garruk

The Magic 2015 prerelease challenge ([rules](https://www.attgamepub.com/2014/07/07/magic-2015-pre-release/)): one challenger against Garruk the Slayer. Everything is in `extension.json` and one rules card, with no program.

- The challenger goes first, with Power Play in their command zone.
- Garruk's player has no library and no hand. Garruk the Slayer starts on their battlefield with 20 loyalty. Forge's AI or a person plays him.

| Card | What it does |
| --- | --- |
| Hunted by Garruk (art: Garruk the Slayer, Brad Rigney) | Garruk's player skips their draw step, can't be attacked, has hexproof, and doesn't lose the game for having no life, poison, drawing from an empty library or commander damage. Garruk the Slayer can't leave the battlefield while he has loyalty: a replacement that prevents the move, tested on the card as it last was on the battlefield (`ValidLKI`), since Forge tests `ValidCard` on the card's copy for its new zone, which has no counters. With no loyalty, the state-based action puts him in the graveyard, and when he leaves the battlefield his player loses the game. |

The rules page leaves open whether the player at the table for Garruk can be attacked, targeted or lose, and whether that player has a library. The card plays the challenge as its source frames it: Garruk is the opponent, and only his loyalty decides the game.
