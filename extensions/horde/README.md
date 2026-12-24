# Horde

One to four survivors with a shared life total and shared turns, against a Horde deck that plays itself. The published rulesets are one game with different settings, so each is a preset (`PRESETS` in `src/rules.mjs`), and the players can choose their own.

The rules come in two halves. The table's are the mode's options: life, setup turns, when the Horde falls, bans. The program sets them when the leader chooses a ruleset, and again when the number of survivors changes (`setOptions` in `src/rules.mjs`). With their own rules, the leader sets life and setup turns for each number of survivors, by changing them while the lobby has that many seats. The Horde deck has its own in its `horde:` tags: how much of it is used, how its waves end, whether it blocks, whether it has a hand.

| File | What it does |
| --- | --- |
| `main.mjs` | The program: seats, decks, cards and the Horde's turn. |
| `src/rules.mjs` | The rulesets, a deck's own rules, and the Horde's library for a game. |
| `src/player.mjs` | Plays the Horde's seat. |
| `ban-lists/` | The published ban lists. The server refuses decks with a card on the chosen one. A leader can also choose a list that another extension has. |
| `src/bans.mjs` | The cards that a leader bans by typing them. |
| `src/tokens.mjs` | The token cards: their names, and the scripts they are made from. |
| `cards/`, `sets/` | The rules cards. |

How a game is set up:

- The survivors are one team with shared life and turns, by Forge's Two-Headed Giant rules, which work for a team of any size. Each starts at the shared total.
- The first survivor has Power Play, the Conspiracy card that makes its owner go first.
- The Horde is the last seat, on a team of its own, with no opening hand and its rules cards in its command zone. Forge gives a team with shared turns one and a half times its life; the Horde's never matters.

## The rules cards

Every Horde game has Horde Rules. The other cards are the rules that differ between rulesets; the ones that a game's rules name are put in (`rulesCards` in `src/rules.mjs`).

| Card | What it does | Presets |
| --- | --- | --- |
| Horde Rules (art: Grave Titan, Nils Hamm) | The Horde skips its draw step. Its creatures have haste and attack each combat if able. Its life never changes: damage is dealt to it as usual, so lifelink and "whenever this deals damage" work, and each point mills a card as the damage's result (a static trigger, not on the stack), infect damage included. Other life loss does nothing, unless Horde Life Loss Mills is there too. It can't gain life, and doesn't lose for commander damage or for having no life. | All |
| Horde Setup: One Turn, Two Turns, Three Turns, Four Turns (art: Zombie Apocalypse, Peter Mohrbacher) | The Horde skips each turn that would begin before the survivors have had that many. | Three: Classic, MTG Wiki, HordeMagic.com. Open Source: three for one or two survivors, two for three or four. |
| Horde Wave: Tokens and a Card (art: Army of the Damned, Ryan Pancoast) | In its precombat main phase the Horde casts the cards in its hand, then reveals until a card that isn't a token card, casts the token cards, and casts that card last, all without paying mana. | Classic, Open Source, MTG Wiki |
| Horde Wave: Until Uncommon (art: Endless Ranks of the Dead, Ryan Yee) | The Horde reveals until an uncommon, rare or mythic rare card and casts them, that card last. Scripts can't test rarity: the extension marks those cards of the library with the SVar HordeWaveEnd as the first turn starts (`beforeFirstTurn` in `main.mjs`). | HordeMagic.com |
| Horde Can't Block (art: Gravecrawler, Steven Belledin) | Horde creatures can't block. | Classic, Open Source |
| Horde Blocks with Defenders (art: Wall of Bone, Anson Maddocks) | Horde creatures can't block unless they have defender. | HordeMagic.com |
| Horde Falls: Library and Creatures (art: Vengeful Dead, Alex Horley-Orlandelli) | When the Horde's library is empty and it controls no creatures and no spells, it loses. | Classic, Open Source |
| Horde Falls: Library, Hand and Creatures (art: Submerged Boneyard, Cliff Childs) | The same, with its hand empty too. | MTG Wiki |
| Horde Falls: Library and Battlefield (art: Crumbling Necropolis, Dave Kendall) | The same, with no permanents at all. | HordeMagic.com |
| Horde Life Loss Mills (art: Mind Rot, Seb McKinnon) | Life loss that isn't damage mills the Horde that many cards. Forge checks "can't change life" before it runs life loss replacements (`Player.loseLife`), so Horde Rules keeps the Horde's life with replacements that stand aside for this card. | MTG Wiki |
| Horde Has No Hand (art: Undead Augur, Sara Winters) | A draw casts the top card of the Horde's library instead; a permanent the Horde owns that would return to its hand goes on top of its library. | HordeMagic.com |
| Horde Attacks Planeswalkers (art: Oath of Liliana, Wesley Burt) | States the open-source article's procedure. The Horde's player does it (`planeswalkerAttacks` in `src/player.mjs`): if the survivors control planeswalkers it flips a coin as the Horde declares attackers and puts the result in the table's chat; on heads, Horde creatures chosen at random attack the planeswalkers, one per loyalty counter, in a random order, and the rest attack a survivor. A card can't declare attacks with a chosen number of creatures. | Open Source |

Each card is shown with a real card's art, credited above. The script names it (`SVar:ArtOf`), and Forge downloads it when it is needed.

## Token cards

"Token" is not a card type, so a token card in a Horde library is a card of the type the game chooses: Creature by default, our choice, or Artifact, Enchantment, Instant or Sorcery. A permanent card is set aside as it would enter the battlefield, cast or put there, and its token is created instead; an instant or sorcery creates its token as it resolves. A token card that would go to a graveyard is exiled. Every token card has the SVar HordeToken naming its token's script, which the rules find token cards by.

Forge has no such cards, and there are no files of them. As a game starts, the program makes the ones that its Horde's library needs, for that game only (`makeTokenCards` in `main.mjs`), from Forge's list of tokens (`src/tokens.mjs`). Each has the picture of its token's printing. A card is named "Horde" and its token's name (`Horde Zombie`); where Forge has several tokens of one name, the one with the shortest script name keeps the plain name and the others add their script (`Horde Zombie (u_2_2_zombie)`).

A Horde deck has its tokens in its tags, by their scripts, and only real cards among its cards:

| Tag | |
| --- | --- |
| `horde:token:b_2_2_zombie=55` | How many of a token it has, from 1 to 999. They count toward the deck's size. |
| `token:b_2_2_zombie=M11\|5` | The set and number of the printing they are shown in. Any deck can have these. |

The deck editor sets both, under Tokens. Its import and export write tokens as lines with their cards' names (`55 Horde Zombie`). Decks from before the tags have those names among their cards: they still play, and the editor changes them to tags as it opens them. Forge's own deck editor keeps the tags but shows only the cards.

`decks/` has nine published Hordes (its README). Classic Zombie Horde is the article's revised 100-card list, with 55 Zombie and 5 Zombie Giant tokens. The Horde plays one of those or one of the player's own Horde decks.

## What the cards can't express

- **Unlimited mana.** The Horde casts its cards without paying, but it has no mana for taxes (Mana Leak, Propaganda) or other costs, which the pages say it always pays.
- **Choices at random.** Classic, Open Source and the MTG Wiki have the Horde choose at random. The Horde's player (`src/player.mjs`) makes every choice that the rules don't dictate at random among the legal ones, and pays every cost it can.
- **Token cards are cards until they enter.** In the library, hand and on the stack a token card is a nontoken card of its type, and only becomes a token as it enters or resolves.
- **HordeMagic.com's attack and activation limits.** Its rule to ignore static effects that stop Horde creatures attacking, and its limits on Horde activated abilities (summoning sickness, once a turn, in the second main phase), aren't applied; its ban list removes most of the cards concerned.
- **MTG Wiki's casting from the graveyard.** The page has the Horde cast cards from its graveyard "when applicable under their instructions" (flashback and the like); the Horde has no mana to pay those costs.

## Where the pages leave a question open

The pages' Open questions are for the table to agree on. Here is what the cards do:

- **Non-Zombie Horde creatures** (Grave Titan): treated as Horde creatures. They have haste, must attack, follow the blocking card, and keep the survivors from winning.
- **Spells on the stack:** the survivors don't win while the Horde has a spell on the stack, so the last wave's spells resolve first.
- **Poison:** more than one survivor plays under Two-Headed Giant's team rules, so the survivors lose at 15 poison counters. A lone survivor loses at 10. Infect damage dealt to the Horde mills it and also gives it poison counters, as infect damage to any player does, and the Horde loses at the same number.
- **"You win the game" cards and other ways to lose** (the Horde drawing from an empty library) follow Forge's rules as usual.
- **Planeswalkers:** without the open-source card, every Horde creature attacks a survivor.
