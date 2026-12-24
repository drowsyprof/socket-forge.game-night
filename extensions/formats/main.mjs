// The formats that Forge doesn't have: their deck rules, and the life they start with.
import { extension } from 'socket-forge.js/extension';
import { LIFE, formatProblem } from './src/judge.mjs';

const forge = await extension({
  checkDeck: (deck, mode) => formatProblem(forge, mode, deck),
  prepareGame: game => (LIFE[game.mode] ? { seats: game.seats.map(s => ({ seat: s.seat, startingLife: LIFE[game.mode] })) } : {}),
});
