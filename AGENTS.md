# For coding agents

Read [CONTRIBUTING.md](CONTRIBUTING.md) and the [design rules](docs/architecture.md#design-rules) first. They apply to you as they do to people. In addition:

- `socket-forge/` and `socket-forge.js/` are submodules, with repositories of their own. Don't edit them as part of a change here.
- `socket-forge/vendor/forge/` is a build checkout. It is reset on a rebuild, so don't edit it.
- Before you start a server, check whether one is already running. Don't stop one you didn't start. Stop yours when you're done.
- Socket Forge shares Forge's own data folder with the player's Forge. Don't delete or change anything in it that you didn't make.
- Report what you ran and what you didn't. Don't say a game was played if it wasn't.
