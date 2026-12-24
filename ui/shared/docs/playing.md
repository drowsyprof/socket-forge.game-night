# How it behaves in a game

Why the match screens do what they do, and where. What the player sees is on the Controls page in a game (**?**), which `src/game/controls.js` holds beside the keys it describes.

We took how it plays from what MTG Arena's players know. No code or assets come from it.

## Passing priority

Forge gives a player priority at every step they stop at, and each time something goes on the stack. `src/game/priority.js` decides whether to pass for them:

| Situation | What happens |
| --- | --- |
| Nothing to play or activate | Passes at once. With something on the stack, after two seconds, so you see it |
| Something to respond to, or a step that isn't your main phase | Passes after a countdown of five seconds. Any key, or a click on a card, stops it |
| Your main phase, attacking, blocking, targets, payments, questions, mulligans | Waits for you |
| Full control is on, or Ctrl is held | Never passes for you |

The person can change both times. Passing further than one step (Resolve All, until a step, always for one ability) is Forge's own, called a yield (`yields.js`).

Three rules keep a pass from landing on the wrong prompt:

- The page decides only when the board it shows is at least as new as the prompt (`promptSeq` against `seq`). The prompt arrives first, and the main UI holds a combat board back for half a second to show the attack.
- Each press names the prompt it is for (`decision`), and the server drops one for an earlier prompt.
- Passing the whole turn is refused for the first second and a half of your turn. A press then was meant for the turn before.

After a press, the button waits until the server answers (`lastPress`, and `teamTurn.js` for teammates who take their turns together).

## The table

| What | Where |
| --- | --- |
| How the boards are arranged for each number of players, and the card sizes | `layout.js` |
| Identical permanents that share a tile | `grouping.js` |
| The instruction in the middle, and what glows | `matchView.js`, `game.js` |
| The mana pool | `manaPool.js` |
| Exiled cards that wait to be played or to come back | `exiled.js` |
| Cards that slide from place to place, damage and life changes | `motion.js`, `events.js` |
| The rope, for people who take long | `rope.js` |
| Questions with many cards, such as a library search | `gallery.js` |
| Putting things in order, and dividing damage | `arrange.js`, `shared/src/assign.mjs` |

`events.js` compares one state with the next to find what happened, for the sounds and the movement. The system's "reduce motion" setting turns the movement off.

## For people who find it hard to follow

Options → Accessibility has these. Both are off at first.

- **Turn and priority markers** say in words whose turn it is, and what the game waits for (`waiting.js`).
- **AI annotations** (`src/annotations/`): at each real decision, an LLM explains it in large plain type along the bottom of the main UI. The table gets smaller, so nothing is covered. The LLM gets only what this page shows its player, and has no tools. The countdown waits for the advice, and then leaves time to read it. It needs the desktop app, which runs the LLM on the player's own computer ([`llm-player`](../../../llm-player/README.md)).

## Our own modes

An extension's notes, questions, options and status line show as they are (`ModeNotes.vue`, `ModeQuestion.vue`, `ModeOptions.vue`). For our own modes, `src/modes/` draws some of them better: BANG!'s role card, the Horde's column, Booster Blitz's piles. They read only what the extension sends to any frontend.

## Card pictures

The server has them, and gets missing ones from Scryfall. Until one arrives a card shows its text. A picture that fails is asked for again after a few seconds (`src/cards/cardArt.js`). A guest playing peer to peer uses their own server's pictures.
