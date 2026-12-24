// Two of Wizards' minigames (https://magic.wizards.com/en/news/feature/magic-minigames-2020-09-14): Booster
// Blitz and Pack Wars. Both are a best of three with cards from packs that are opened as the match starts.
// What a match needs is in `game.data`, which the server keeps, so it goes on after this program was started again.
import { extension, Refusal } from 'socket-forge.js/extension';
import { lines, packWarsDeck } from './src/decks.mjs';
import { ended, over, standing } from './src/match.mjs';
import { aiPiles, asPiles, PILE, pileCount } from './src/piles.mjs';

/** Forge's Conspiracy card that makes its owner go first. */
const GOES_FIRST = 'Power Play';
const RULES = 'Booster Blitz', LIFE = 5, MAX_HAND = 7;

const random = n => Math.floor(Math.random() * n);
const names = game => game.seats.map(s => s.name);
/** What is kept of a card: its printing, and what players see of it as they choose. */
const slim = ({ name, set, art, img, type, cost, text, pt, rarity, mv }) => ({ name, set, art, img, type, cost, text, pt, rarity, mv });

async function openPacks(game, count) {
  const opened = await Promise.all(game.seats.map(() => forge.request('openBoosters', { set: game.options.set, count }).catch(e => { throw new Refusal(e.message); })));
  return { set: opened[0].set, setName: opened[0].setName, cards: opened.map(o => o.cards.map(slim)) };
}

/** Asks a player to split their packs into piles. The order of their choice is the piles: the first three cards are the first pile. */
async function askPiles(game, seat, cards, count) {
  const want = count * PILE;
  const chosen = await game.ask(game.seats[seat].player, {
    id: 'piles', title: `Choose ${want} cards for your ${count} piles`,
    text: `The first ${PILE} you choose are your first pile, the next ${PILE} your second, and so on. Mana is unlimited, so lands do nothing.`,
    choices: cards.map((c, i) => ({ id: String(i), label: `${c.name} (${[c.type, c.pt, c.cost].filter(Boolean).join(', ')})` })), min: want, max: want,
    data: { piles: count, pile: PILE, cards: cards.map(({ mv, ...c }) => c) },
  });
  if (!chosen) throw new Refusal(`${game.seats[seat].name} left.`);
  return asPiles(chosen.map(Number));
}

/** Asks a player which of their opponent's piles the opponent plays next. The piles are face down. */
async function askOpponentsPile(game, seat) {
  const { piles, played, cards } = game.data, other = 1 - seat;
  const left = piles[other].flatMap((_, i) => (played[other].includes(i) ? [] : [i]));
  if (!game.seats[seat].player) return left[random(left.length)];
  const chosen = await game.ask(game.seats[seat].player, {
    id: 'pile', title: `Which pile does ${game.seats[other].name} play?`,
    choices: left.map(i => ({ id: String(i), label: `Pile ${i + 1}` })),
    data: {
      theirs: piles[other].map((pile, i) => (played[other].includes(i) ? pile.map(c => cards[other][c].name) : null)),
      mine: piles[seat].map((pile, i) => ({ cards: pile.map(c => cards[seat][c].name), played: played[seat].includes(i) })),
    },
  });
  if (!chosen) throw new Refusal(`${game.seats[seat].name} left.`);
  return Number(chosen[0]);
}

async function boosterBlitz(game) {
  if (game.number === 1) {
    const packs = Number(game.options.packs), count = pileCount(packs), opened = await openPacks(game, packs);
    const piles = await Promise.all(game.seats.map((s, i) => (s.player ? askPiles(game, i, opened.cards[i], count) : aiPiles(opened.cards[i], count))));
    await game.keep({ ...opened, piles, played: [[], []], match: { first: random(2), rounds: [] } });
  }
  const [theirs, mine] = await Promise.all([askOpponentsPile(game, 0), askOpponentsPile(game, 1)]);
  const { cards, piles, played, match } = game.data, pile = [mine, theirs];
  await game.keep({ ...game.data, played: played.map((p, seat) => [...p, pile[seat]]), match: { ...match, rounds: [...match.rounds, { first: match.first }] } });
  return {
    seats: pile.map((p, seat) => ({
      seat, checked: false, startingLife: LIFE, startingHand: 0, commandCards: seat === match.first ? [RULES, GOES_FIRST] : [RULES],
      deck: { name: `Pile ${p + 1}`, sections: { Main: lines(piles[seat][p].map(c => cards[seat][c])) } },
    })),
  };
}

async function packWars(game) {
  if (game.number === 1) await game.keep({ ...await openPacks(game, 1), match: { first: random(2), rounds: [] } });
  const { cards, set, setName, match } = game.data;
  await game.keep({ ...game.data, match: { ...match, rounds: [...match.rounds, { first: match.first }] } });
  return { seats: cards.map((c, seat) => ({ seat, checked: false, deck: packWarsDeck(`Pack Wars: ${setName}`, c, set), ...(seat === match.first ? { commandCards: [GOES_FIRST] } : {}) })) };
}

const forge = await extension({
  prepareGame: game => (game.mode === 'pack-wars' ? packWars(game) : boosterBlitz(game)),

  /** A pile starts as its player's library, and is their hand by the first turn. Forge takes the size of the opening hand, none, as the maximum. */
  async beforeFirstTurn(game) {
    if (game.mode !== 'booster-blitz') return;
    await Promise.all(game.seats.map(async ({ seat }) => {
      await game.setHandSize(seat, { max: MAX_HAND, starting: MAX_HAND });
      for (const c of await game.zone(seat, 'Library')) await game.moveCard(c.id, 'Hand');
    }));
  },

  async gameOver(game, winners) {
    const match = ended(game.data.match, winners.length === 1 ? winners[0] : -1);
    await game.keep({ ...game.data, match });
    const isOver = over(match, game.mode === 'pack-wars' ? 5 : game.data.piles[0].length);
    await game.status(standing(match, names(game), isOver));
    return !isOver;
  },
});
