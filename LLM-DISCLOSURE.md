# How LLMs are used here

LLMs wrote most of the code in this project, and the app has optional LLM features. This page covers both, so you can decide how you feel about it before you use the app or contribute.

## Writing the code

Most of the code was written by LLMs, under my direction. That includes Socket Forge and its JavaScript library. Much of the documentation was drafted the same way. Commits don't mark which lines came from an LLM, so assume any of them could have.

I'm a software engineer. I was programming long before these tools existed, and I did research on LLMs at university. This is a side project next to a full-time job, and LLMs are how it gets built in the time I have.

What I put my own time into is the design: what gets built, where each part belongs, and whether the project can still be maintained a year from now. You can judge that for yourself:

- [Architecture](docs/architecture.md) explains the parts and the rules that keep them apart.
- Forge decides the rules of the game. This project doesn't reimplement them.
- Each part has automated tests, and every pull request runs the app's.

There will still be bugs and awkward code. Please report them as you would for any project.

If you'd rather not use software made this way, I understand.

## LLM features in the app

These are experiments. They are **off by default**: nothing about LLMs appears until you turn on **Options → Experimental LLM Content**.

**LLM players.** An LLM can take a seat at the table. Forge's own AI plays Magic better than LLMs do, so they aren't there to be stronger opponents. They're for social formats. In a hidden-role game such as BANG! Magic, players bluff, accuse and read each other, and a conventional game AI can't do that. LLM players make it possible to try out fan-made social variants without gathering a full table each time.

**AI annotations.** An LLM explains the current decision in large, plain type: what is going on, what your choices are, and what to click. I made this for my dad, who loves Magic but has trouble with his vision and with keeping up with busy multiplayer boards.

### What they use and send

- They run on your own computer, from the desktop app or a command, with tools you have installed: Claude, Codex or a local model through Ollama. Game Night has no LLM service of its own and includes no account or key.
- With Claude or Codex, game information goes to that company under your account: what the seat or player can see, and for LLM players the table's chat. With a local Ollama model it stays on your computer.
- An LLM player is given only what its seat is allowed to see. It doesn't get other players' hands or secret roles.

## Contributing with LLMs

You may use them. You are still the author: understand the change, test it, and be ready to explain it. Forge [asks the same](https://github.com/Card-Forge/forge/blob/master/CONTRIBUTING.md) of its contributors. See [CONTRIBUTING.md](CONTRIBUTING.md).
