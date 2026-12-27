# The UIs

The pages people play in. Vue 3 and Vite, with no component library. There are three, each an app of its own:

| Folder | For | Served at |
| --- | --- | --- |
| [`main/`](main) | A computer, with a mouse and keyboard | `/` |
| [`mobile/`](mobile) | A phone held upright | `/mobile/` |
| [`controller/`](controller) | A game controller, on a television or a desk | `/controller/` |
| [`shared/`](shared) | Not a UI: what the three have in common | |

A UI holds only its own match screen, its frame around the menus, and how it takes input. Everything else is in `shared/`: the connection, the state, the logic, and the menu screens. A phone that opens the main UI is sent to the mobile one, and Options changes which UI a device uses (`shared/src/app/uiMode.js`).

`npm run dev -- mobile` runs one with live reload ([Set up](../CONTRIBUTING.md#set-up)).

## `shared/`

`src/` has a folder for each feature: `lobby/`, `drafts/`, `quest/`, `decks/` and so on. In a feature's folder:

- `actions.js`, or a file named for the feature, handles the server's messages, and asks for things.
- Other `.js` files are logic without Vue. Each says at its top what it is for.
- `.vue` files are its screens.

These are used by all of them:

| Where | What |
| --- | --- |
| `src/connection.js` | The connection. Features send with `request` or `attempt`, and listen with `on` |
| `src/store.js` | The state that the screens draw |
| `src/features.js` | Loads every feature's messages. A new feature is added here |
| `src/menus/menu.js` | The menus |
| `src/game/` | The match: everything the three match screens build on |
| `src/app/settings.js` | The person's own settings, and their defaults |

The menus' tiles show the art of real cards, which the server gets as any card's picture, or Scryfall for a card Forge doesn't have. `/tile-art.html` on the main UI's development server chooses them (`src/tileArtEditor/`).

More: [how it behaves in a game](shared/docs/playing.md), [how the menus are arranged](shared/docs/menus.md), and [which of Forge's settings we offer](shared/docs/forge-settings.md).

## `mobile/`

Laid out as a game for two, whatever the table's size: one opponent's board at a time above, yours below, and a chip for each player across the top. `shared/src/game/oneBoard.js` decides which board shows.

A tap on a card shows it large, with a button for what it can do now. Holding a card lifts it, and dropping it acts: on the table to play it, on a target, or on a player to attack (`gestures.js` decides, `lift.js` moves it). `menus.css` fits the shared menu screens to a phone.

## `controller/`

One thing on the screen has the focus. The stick or the directional buttons move it to the nearest thing that way, and A presses it. The other buttons press a control that is on the screen, and a bar along the bottom says what each does now.

| File | What it does |
| --- | --- |
| `nearest.js` | Which thing is next in a direction |
| `focus.js` | What has the focus, and where it goes when the screen changes |
| `controls.js` | Which control each button presses |
| `controller.js` | Puts those together |

A screen can say where the focus should start with `data-pad-home`, and give a button to a control with `data-pad`. `shared/src/pads/` reads the controllers, and the keyboard as one. A browser knows the layout of most controllers. For one it doesn't, the player shows us each button (`setup.js`), and this browser keeps the layout. The main UI offers the controller UI when a button is pressed (`offer.js`).

## Conventions

- Components read and change the state through the store. Props are for what a display component draws.
- Forge decides what is legal. The UI highlights what Forge says can be clicked.
- Don't match Forge's English text. Use the message's fields.
- Ask yes or no questions with `confirmed` (`shared/src/app/confirm.js`), not the browser's `confirm`.

In development, `window.__gn` has the store, `request` and `answer`, for trying things from the browser's console.

`npm test` runs the tests, in Node, without a browser or a server.
