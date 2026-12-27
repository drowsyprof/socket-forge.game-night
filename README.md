# Game Night

A web app for playing Magic: The Gathering with friends, on [Forge](https://github.com/Card-Forge/forge)'s rules engine.

Forge runs the rules, the cards and the AI. [Socket Forge](https://github.com/drowsyprof/socket-forge) runs Forge as a server, with lobbies, chat, drafts and tournaments. Game Night is what you see: the table, the menus, and modes of our own. It is a free, unofficial fan project, and it isn't part of Forge.

**To play,** get the [desktop app](https://github.com/drowsyprof/socket-forge.game-night.desktop). It has everything in it. This repository is for working on Game Night, or running it yourself.

## What it does

- **Forge's own games:** Constructed, Commander and its relatives, drafts, Sealed, Quest, Planar Conquest, gauntlets, puzzles and Adventure.
- **Playing together:** invite people by link or by a code, on your network or over the internet. They need a browser, or the app.
- **Modes of our own:** cooperative Horde, BANG! Magic (hidden roles), Hunted by Garruk, Pendragon, Pauper Commander, Creature Feature, Pack Wars and Booster Blitz.
- **Events:** single elimination, Swiss or round robin, saved after every game, with your own decks or the ones you just drafted together.
- **Three screens:** for a computer, a phone, and a game controller.
- **Optional LLM features,** off until you turn them on: LLM players for social games, and advice in large type for people who find busy boards hard to follow. [How LLMs are used here](LLM-DISCLOSURE.md) explains both.

## Should you use this or Forge Web?

Forge has its own browser client, Forge Web. It is official, it is part of Forge, and desktop and mobile Forge can join its games. Game Night can't join those games. Choose Game Night if you prefer its screens or want the modes above.

## Run it from source

You need Git, Node 22.12 or newer, a Java 17 or newer JDK, and Maven.

```bash
git clone --recurse-submodules https://github.com/drowsyprof/socket-forge.game-night.git
cd socket-forge.game-night
npm install
npm start
```

The first start downloads and builds Forge, which takes a few minutes. Then it prints the address to open. That address makes you the server's admin, so keep it to yourself. Stop it with Ctrl-C.

Friends on your network can join once you allow it: see [Playing over a network](https://github.com/drowsyprof/socket-forge/blob/main/docs/settings.md#playing-over-a-network).

## How it is built

| Folder | What it is |
| --- | --- |
| [`ui/`](ui/README.md) | The three UIs, and what they share. Vue 3 and Vite |
| [`extensions/`](extensions/README.md) | Our modes, formats and decks, as extensions for Socket Forge |
| [`llm-player/`](llm-player/README.md) | LLM players, and the advice for people |
| [`shared/`](shared/README.md) | Rules that more than one of these needs |
| [`test-decks/`](test-decks/README.md) | Decks for trying the less common prompts |
| [`socket-forge`](https://github.com/drowsyprof/socket-forge) | A submodule: the server, in Java |
| [`socket-forge.js`](https://github.com/drowsyprof/socket-forge.js) | A submodule: the library that connects to it |

[Architecture](docs/architecture.md) explains how they fit together. To make your own Forge frontend, start with Socket Forge and its library. You don't need anything from Game Night.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

GPL-3.0-or-later ([LICENSE](LICENSE)). Card art and the app's icon aren't covered by it: see [NOTICE.md](NOTICE.md).
