# Shared rules

What both the UIs and the LLM player need. Import a module by its file: `import { suggest } from '@game-night/shared/assign.mjs'`.

| Module | What it holds |
| --- | --- |
| `decision.mjs` | Whether a seat has a real choice to make now |
| `assign.mjs` | The checks and the suggested split for dividing damage, which Forge's own dialog would do |
| `personas.mjs` | The LLM players' personalities |

They run in the browser as well as in Node, so they use no Node modules.
