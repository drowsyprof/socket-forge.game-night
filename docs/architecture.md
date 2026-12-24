# Architecture

```text
 a browser, a phone, the desktop app      LLM players       extensions
 (ui/)                                    (llm-player/)     (extensions/)
        │                                      │                 │
        │      Socket Forge's protocol, through socket-forge.js  │
        ▼                                      ▼                 ▼
 ┌─────────────────────────────────────────────────────────────────┐
 │ Socket Forge (Java), with Forge inside it                       │
 └─────────────────────────────────────────────────────────────────┘
```

Game Night has no server of its own. Socket Forge serves our pages, and runs our extensions. `npm start` builds the pages and starts Socket Forge with both. The [desktop app](https://github.com/drowsyprof/socket-forge.game-night.desktop) does the same in a window.

## Who does what

| Part | Its job | Not its job |
| --- | --- | --- |
| Forge | Rules, cards, AI players, its own game modes | |
| Socket Forge | Lobbies, chat, drafts, tournaments, saved games, and offering Forge to any program | Anything specific to Game Night |
| socket-forge.js | Connecting, peer to peer, and turning messages into functions and events | Drawing anything |
| UI | Draws the table and menus, and asks the player | Deciding what is legal |
| Extensions | Our modes: their cards, decks, options, and programs that follow a game | Screens. They must work in anyone's frontend |
| LLM player | Plays as an ordinary player, or advises a person | Seeing more than its seat may see |

## Words we use

These are Socket Forge's words, and ours too.

- **Server:** a running Socket Forge.
- **Admin:** whoever has the server's admin key. Usually the person whose computer it runs on.
- **Player:** anyone connected: a person, a bot or an LLM.
- **Lobby:** where players gather, choose decks and start games. Its **leader** decides its settings.
- **Seat:** a place in a lobby or a game, for a player or for Forge's AI.
- **Mode:** what a lobby plays. Some are Forge's, and some are from extensions.
- **Extension:** a folder that adds modes, cards or decks to a server.
- **Frontend:** a program that people play in. Ours is Game Night, and it has three **UIs**.

## Who can connect

Socket Forge decides this ([its security](https://github.com/drowsyprof/socket-forge#security)). In short:

- The server listens to its own computer only, until its admin allows more.
- Being on that computer doesn't make you the admin. Only the admin key does.
- A player can do nothing to the server's settings, saves or decks.
- Other websites can't use the server.
- Peer to peer, an app connects by a code that is good for as long as the server runs. Only an admin can turn it on.

## What happens when you play a card

1. Forge asks a player for a decision. The server sends it as a `prompt`, or as an `ask` for a question such as choosing from a list.
2. The player clicks, and the page sends what they clicked (`act`) or their answer (`answer`).
3. Forge carries it out, or refuses it. The server sends the new `state`, and the page draws it.

[The protocol](https://github.com/drowsyprof/socket-forge/blob/main/docs/protocol.md) has every message.

## Design rules

1. **Forge decides the rules.** Don't reimplement them. If the UI allows an illegal move, find out what Forge's own client does and do that.
2. **Socket Forge knows nothing about Game Night.** When we need something from Forge, add a general message there that any program could use, and keep the decision here.
3. **An extension doesn't count on our UI.** It speaks through notes, questions and a status line, which any frontend can show. Our UI may show the same thing more nicely.
4. **Check what Forge's dialogs check.** Forge trusts a few answers, such as how combat damage is divided, because its own dialogs check them. Our UI and LLM player have to check them too ([`shared/src/assign.mjs`](../shared/src/assign.mjs)).
5. **Don't match Forge's English text.** Use a message's fields. If one is missing, add it to Socket Forge.
6. **Fix cards in Forge,** not here.
7. **Shared logic goes in plain modules, with tests.** A component keeps its own behavior.

## Finding your way in the code

| To change | Start in |
| --- | --- |
| A screen | [`ui/README.md`](../ui/README.md) |
| What a menu offers | `ui/shared/src/menus/menu.js`, and [how the menus are arranged](../ui/shared/docs/menus.md) |
| A question from Forge | `ui/shared/src/game/AskDialog.vue` |
| When the game passes by itself | `ui/shared/src/game/priority.js` |
| One of our modes | Its folder in [`extensions/`](../extensions/README.md) |
| A format's deck rules | `extensions/formats/src/rules.mjs` |
| What an LLM player is told | `llm-player/src/prompt.mjs`, `view.mjs` |
