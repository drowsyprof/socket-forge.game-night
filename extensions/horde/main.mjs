// Horde as an extension: the survivors are one team, and this adds the Horde's seat and plays it.
import { extension, Refusal } from 'socket-forge.js/extension';
import { banned, parseList } from './src/bans.mjs';
import { playHorde } from './src/player.mjs';
import { deckRules, library, rulesCards, setOptions, tableRules, tokensOf } from './src/rules.mjs';
import { byCardName, cardScript, withTokenCards } from './src/tokens.mjs';

const HORDE = 'The Horde';
/** Forge's Conspiracy card that makes its owner go first. */
const GOES_FIRST = 'Power Play';
/** Card scripts can't test a card's rarity, so the rule "until an uncommon" stops at cards with this SVar. */
const WAVE_END = 'HordeWaveEnd', WAVE_END_RARITIES = ['Uncommon', 'Rare', 'MythicRare'];

/** The token that each token card makes (src/tokens.mjs). Forge's tokens stay the same while the server runs. */
let tokenCards = null;
const allTokenCards = async game => (tokenCards ??= byCardName(await game.listTokens()));

/** The picture of the printing that a deck's tags choose for a token (`token:b_2_2_zombie=M11|5`), else Forge's. */
async function pictureOf(game, token, tags = []) {
  const tag = `token:${token.script}=`, chosen = tags.find(t => t.startsWith(tag))?.slice(tag.length);
  if (!chosen) return token.img;
  return (await game.tokenPrintings(token.script)).find(p => `${p.set}|${p.number}` === chosen)?.img ?? token.img;
}

/** What the rules throw is for the players to read. */
async function told(work) {
  try { return await work(); }
  catch (e) { throw e instanceof RangeError ? new Refusal(e.message) : e; }
}

const names = deck => Object.values(deck.sections ?? {}).flat().map(c => c.name);

/** Makes the token cards that a deck names, for this game, in the type that the Horde's deck asks for. */
async function makeTokenCards(game, deck, type) {
  const cards = await allTokenCards(game);
  for (const name of names(deck)) {
    const token = cards.get(name);
    if (token) await game.registerCard(cardScript(token, name, type), { img: await pictureOf(game, token, deck.tags) });
  }
}

await extension({
  setOptions: (options, { seats, data }) => setOptions(options, seats, data),

  checkLobby: game => told(() => { deckRules(game.options.deck.tags); tokensOf(game.options.deck.tags); }),

  prepareGame: (game, decks) => told(async () => {
    const survivors = game.seats.length, rules = tableRules(game.options), horde = deckRules(game.options.deck.tags);
    const bans = parseList(game.options['more-bans']);
    decks.forEach((deck, i) => {
      const found = banned(bans, names(deck));
      if (found.length) throw new Refusal(`${game.seats[i].name}'s deck has banned cards: ${found.join(', ')}.`);
    });
    const whole = withTokenCards(game.options.deck, tokensOf(game.options.deck.tags), await allTokenCards(game));
    const deck = library(whole, horde, survivors);
    await makeTokenCards(game, deck, horde.tokenType);
    return {
      // A team that shares its life has every survivor at the shared total.
      seats: game.seats.map(({ seat }) => ({ seat, team: 0, startingLife: rules.life, ...(seat === 0 ? { commandCards: [GOES_FIRST] } : {}) })),
      addedSeats: [{
        name: HORDE, playedBy: 'program', team: 1, startingHand: 0, checked: false,
        deck, commandCards: rulesCards(rules, horde),
      }],
      sharedTeamTurns: true,
    };
  }),

  async beforeFirstTurn(game) {
    if (deckRules(game.options.deck.tags).wave !== 'uncommon') return;
    const seat = game.seats.find(s => s.playedBy === 'program').seat;
    for (const c of await game.zone(seat, 'Library')) if (WAVE_END_RARITIES.includes(c.rarity)) await game.setSVar(c.id, WAVE_END);
  },

  playSeat(game, seat) {
    playHorde(seat, {
      blocks: deckRules(game.options.deck.tags).block,
      planeswalkers: tableRules(game.options).planeswalkers,
      say: text => game.say(HORDE, text).catch(() => {}),
      log: console.error,
    });
  },
});
