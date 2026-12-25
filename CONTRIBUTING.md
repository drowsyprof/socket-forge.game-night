# Contributing

Bug reports, fixes and ideas are welcome. For a large change, open an issue first so we can agree on where it belongs.

[The project board](https://github.com/users/drowsyprof/projects/2) has the work planned in all the repositories. Take something from **Ready**: say so on its issue, and we'll assign it to you.

## Which repository?

| What you want to change | Where |
| --- | --- |
| A card or rule that works wrongly | Usually [Forge](https://github.com/Card-Forge/forge). Check whether it also happens in Forge's own app |
| Lobbies, drafts, tournaments, saved games, or what the server sends | [socket-forge](https://github.com/drowsyprof/socket-forge) |
| The JavaScript library, and peer to peer | [socket-forge.js](https://github.com/drowsyprof/socket-forge.js) |
| The desktop app, its installers and updates | [socket-forge.game-night.desktop](https://github.com/drowsyprof/socket-forge.game-night.desktop) |
| Screens, our modes and formats, LLM features | This repository |

## Set up

Follow [Run it from source](README.md#run-it-from-source). If you cloned without the submodules, run `git submodule update --init`.

For work on the screens, live reload shows a change as you save it:

```bash
npm run dev                 # the main UI, on port 5180
npm run dev -- mobile       # the mobile UI, on port 5181
npm run dev -- controller   # the controller UI, on port 5182
```

## Test

```bash
npm test
```

This runs every test in this repository. It doesn't need Forge or Java. Each folder's tests also run alone, such as `npm test --workspace @game-night/ui-shared`.

If you change how a game plays or looks, play one. The [test decks](test-decks/README.md) reach the less common prompts.

## Before you open a pull request

- Read the [design rules](docs/architecture.md#design-rules).
- Add a test that fails without your fix.
- Say what you played, and what you didn't test.
- Don't copy code or assets from MTG Arena or any other closed game.

You may use LLMs. You are the author either way: understand the change and be ready to explain it.

## Changing a submodule

`socket-forge` and `socket-forge.js` are pinned here to one commit each. Make the change in their repository first. Once it is merged, move the pin in a pull request here:

```bash
git -C socket-forge fetch
git -C socket-forge checkout <commit>
git add socket-forge
```
