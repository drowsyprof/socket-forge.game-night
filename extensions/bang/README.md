# BANG! Magic

Commander with secret roles, for five or six players ([the original post](https://www.reddit.com/r/magicTCG/comments/1w81fm/bang_magic/)). Forge plays an ordinary game of everyone against everyone. The program (`main.mjs`) deals the roles (`src/roles.mjs`), tells each player what they may know, and ends the game when a side has won.

| Role | Wins when |
| --- | --- |
| Sheriff, known to all, goes first | Every Outlaw and the Renegade is out. |
| Deputy | The Sheriff wins. |
| Outlaw | The Sheriff is out, unless the Renegade wins by it. |
| Renegade | It is the last one alive. |

## What a frontend gets

Each player has the note `role`. Its `data` has their `role` and `objective`, and `roles`, the ones they know: each with its `seat` and its `player`'s id on the board. When the game is over it has them all, with `side` (`law`, `outlaws`, `renegade`, `draw` or `player`, when a card won the game) and `won`.
