// Forge's Quest mode (Socket Forge's protocol, Quest): the server runs Forge's own quest code on Forge's quest
// saves; this module holds the client's side of it: the new-quest form's message, labels for the
// codes the server sends, the deck builder over the player's collection, the shop's basket, and the
// tournament bracket's rows.
import { BASICS } from '../drafts/limited.js';

/** Forge's quest difficulties, by the index the server sends. */
export const DIFFICULTIES = ['Easy', 'Medium', 'Hard', 'Expert'];

/** Forge's starting pools (StartingPoolType), as the new-quest form offers them. */
export const POOLS = [
  { id: 'Complete', name: 'Every card', sub: 'A pool from all of Forge\'s cards' },
  { id: 'Sanctioned', name: 'A format', sub: 'Cards of one of Forge\'s sanctioned formats' },
  { id: 'Casual', name: 'Chosen sets', sub: 'Cards of the sets you list' },
  { id: 'Precon', name: 'A starter deck', sub: 'One of Forge\'s quest starter decks' },
  { id: 'DraftDeck', name: 'A draft', sub: 'The cards of one of your drafts' },
  { id: 'SealedDeck', name: 'A sealed pool', sub: 'The cards of one of your sealed pools' },
  { id: 'Cube', name: 'A cube', sub: 'The cards of one of Forge\'s cubes' },
];

/** How Forge deals the starting pool. */
export const DISTRIBUTIONS = [
  { id: 'balanced', name: 'Balanced' },
  { id: 'surprise', name: 'Surprise me' },
  { id: 'random', name: 'Random' },
  { id: 'boosters', name: 'Boosters' },
];

export const COLORS = [['W', 'White'], ['U', 'Blue'], ['B', 'Black'], ['R', 'Red'], ['G', 'Green'], ['C', 'Colorless']];

/** A blank new-quest form, as Forge's New Quest screen starts. */
export function newQuestForm() {
  return {
    name: '', difficulty: 0, mode: 'classic', commander: false, world: '',
    pool: 'Complete', format: '', sets: '', precon: '', deck: '',
    distribution: 'balanced', boosters: 10, colors: [], artifacts: true, completeSet: false, duplicates: false,
    prizes: '', prizeFormat: '', prizeSets: '', unlocks: true,
  };
}

const setList = text => String(text ?? '').split(/[\s,]+/).map(s => s.trim().toUpperCase()).filter(Boolean);

/** Why the form can't make a quest yet, or null. */
export function formProblem(f) {
  if (!f.name.trim()) return 'Name the quest.';
  if (f.pool === 'Sanctioned' && !f.format) return 'Choose the format.';
  if (f.pool === 'Precon' && !f.precon) return 'Choose a starter deck.';
  if (['DraftDeck', 'SealedDeck', 'Cube'].includes(f.pool) && !f.deck) return 'Choose the deck the pool comes from.';
  if (f.prizes === 'Sanctioned' && !f.prizeFormat) return "Choose the prizes' format.";
  return null;
}

/** The new quest for the form (forge.quest.create): only the fields its choices use. */
export function newQuest(f) {
  const m = {
    name: f.name.trim(), difficulty: Number(f.difficulty), mode: f.mode, commander: !!f.commander,
    pool: f.pool, distribution: f.distribution, artifacts: !!f.artifacts, completeSet: !!f.completeSet,
    duplicates: !!f.duplicates, unlocks: !!f.unlocks,
  };
  if (f.world) m.world = f.world;
  if (f.pool === 'Sanctioned') m.format = f.format;
  if (f.pool === 'Casual') m.sets = setList(f.sets);
  if (f.pool === 'Precon') m.precon = f.precon;
  if (['DraftDeck', 'SealedDeck', 'Cube'].includes(f.pool)) m.deck = f.deck;
  if (f.distribution === 'boosters') m.boosters = Number(f.boosters);
  if (f.distribution === 'balanced' && f.colors.length) m.colors = [...f.colors];
  if (f.prizes) {
    m.prizes = f.prizes;
    if (f.prizes === 'Sanctioned') m.prizeFormat = f.prizeFormat;
    if (f.prizes === 'Casual') m.prizeSets = setList(f.prizeSets);
  }
  return m;
}

/** "Hard opponent" from a duel's difficulty code. */
export const difficultyLabel = code => code ? code[0].toUpperCase() + code.slice(1) : '';

/** The line under a quest's name in the list. */
export function questLine(q) {
  if (q.problem) return q.problem;
  const bits = [DIFFICULTIES[q.difficulty] ?? '', q.mode === 'fantasy' ? 'Fantasy' : 'Classic'];
  if (q.commander) bits.push('Commander');
  bits.push(`${q.wins}–${q.losses}`, `${q.credits} credits`);
  return bits.filter(Boolean).join(' · ');
}

/** The hub's "next challenge" line from challengeIn. */
export function challengeLine(n) {
  if (n == null) return '';
  return n === 0 ? 'A new challenge is ready.' : `Next challenge in ${n} ${n === 1 ? 'win' : 'wins'}.`;
}

// ---------- The quest deck builder ----------

const countsOf = list => {
  const m = {};
  for (const c of list ?? []) m[c.name] = (m[c.name] ?? 0) + (c.count ?? 1);
  return m;
};

/**
 * A builder for a quest deck (the server's `questDeck`): the collection as counts by name with each
 * name's first printing, and the deck's sections as counts by name. A deck may hold each card as
 * many times as the player owns it, across its sections, and basic lands freely (Forge's quest
 * deck editor and its Add Basic Lands).
 */
export function newQuestBuilder(d) {
  const s = d?.sections ?? {};
  const cards = {};
  for (const c of [...(d?.pool ?? []), ...(s.Main ?? []), ...(s.Sideboard ?? []), ...(s.Commander ?? [])]) if (!cards[c.name]) cards[c.name] = { ...c, count: undefined };
  return {
    name: d?.name ?? '', oldName: d?.name ?? null, commanderQuest: !!d?.commander,
    pool: countsOf(d?.pool), cards,
    deck: countsOf(s.Main), sideboard: countsOf(s.Sideboard), commander: countsOf(s.Commander),
  };
}

const sum = m => Object.values(m).reduce((n, k) => n + k, 0);

/** How many of a card are left in the collection outside the deck. Basic lands are never short. */
export function questLeft(b, name) {
  if (BASICS.includes(name)) return Infinity;
  return (b.pool[name] ?? 0) - (b.deck[name] ?? 0) - (b.sideboard[name] ?? 0) - (b.commander[name] ?? 0);
}

/** Moves one of a card into a section ('deck', 'sideboard' or 'commander') when one is left. */
export function questAdd(b, name, section = 'deck') {
  if (questLeft(b, name) <= 0) return false;
  b[section][name] = (b[section][name] ?? 0) + 1;
  return true;
}

/** Moves one of a card out of a section, back to the collection. */
export function questRemove(b, name, section = 'deck') {
  if (!b[section][name]) return false;
  if (--b[section][name] === 0) delete b[section][name];
  return true;
}

export const questDeckSize = b => sum(b.deck) + sum(b.commander);

/** The collection's cards outside the deck, filtered by a text in the name or type: [{ ...card, count }]. */
export function questPool(b, filter = '') {
  const f = filter.trim().toLowerCase();
  return Object.keys(b.pool)
    .map(n => ({ ...b.cards[n], count: BASICS.includes(n) ? b.pool[n] - (b.deck[n] ?? 0) - (b.sideboard[n] ?? 0) : questLeft(b, n) }))
    .filter(c => c.count > 0 && (!f || c.name.toLowerCase().includes(f) || (c.type ?? '').toLowerCase().includes(f)))
    .sort((x, y) => (x.mv ?? 0) - (y.mv ?? 0) || x.name.localeCompare(y.name));
}

/** A section's cards, by mana value: [{ ...card, count }]. */
export function questSection(b, section = 'deck') {
  return Object.entries(b[section]).map(([name, count]) => ({ ...(b.cards[name] ?? { name, group: 'land' }), name, count }))
    .sort((x, y) => (x.group === 'land') - (y.group === 'land') || (x.mv ?? 0) - (y.mv ?? 0) || x.name.localeCompare(y.name));
}

/** The deck to save (forge.quest.saveDeck). */
export function questDeck(b) {
  const list = m => Object.entries(m).filter(([, n]) => n > 0).map(([name, count]) => ({ name, count }));
  return { name: b.name.trim(), ...(b.oldName ? { oldName: b.oldName } : {}), main: list(b.deck), sideboard: list(b.sideboard), commander: list(b.commander) };
}

// ---------- The spell shop ----------

/** A basket's total: the price of each item times how many. basket: { key: count }; items: the shop's or the collection's list. */
export function basketTotal(basket, items) {
  let total = 0;
  for (const it of items ?? []) total += (basket[it.key] ?? 0) * it.price;
  return total;
}

/** Puts one more of an item in the basket, up to how many there are. */
export function basketAdd(basket, item) {
  const n = basket[item.key] ?? 0;
  if (n >= item.count) return false;
  basket[item.key] = n + 1;
  return true;
}

/** A basket's items, to buy or sell (forge.quest.buy, forge.quest.sell). */
export function basketItems(basket) {
  return Object.entries(basket).filter(([, n]) => n > 0).map(([key, count]) => ({ key, count }));
}

/** The shop's items filtered by a text and a kind ('' for every kind). */
export function shopFilter(items, text = '', kind = '') {
  const f = text.trim().toLowerCase();
  return (items ?? []).filter(i => (!kind || i.kind === kind) && (!f || i.name.toLowerCase().includes(f) || (i.type ?? '').toLowerCase().includes(f)));
}

// ---------- Quest Draft tournaments ----------

/**
 * The bracket's rounds for the tournament screen from the server's fifteen standings: the first round's
 * four pairs, the semi-finals' two, the final, and the winner.
 */
export function bracketRounds(standings) {
  const s = standings ?? [];
  const name = i => s[i] ? (s[i].who === 'undetermined' ? '—' : s[i].name) : '—';
  const you = i => s[i]?.who === 'you';
  const pairs = (from, n) => Array.from({ length: n }, (_, k) => [from + 2 * k, from + 2 * k + 1].map(i => ({ name: name(i), you: you(i) })));
  return [
    { title: 'Round 1', pairs: pairs(0, 4) },
    { title: 'Semi-finals', pairs: pairs(8, 2) },
    { title: 'Final', pairs: pairs(12, 1) },
    { title: 'Winner', pairs: [[{ name: name(14), you: you(14) }]] },
  ];
}

/** "First place" from the server's placement number. */
export const placeLabel = p => ['', 'First place', 'Second place', 'Third place', 'Fourth place'][p] ?? '';

// ---------- After a game ----------

/** The end screen's title line for a quest result. */
export function resultTitle(r) {
  if (!r) return '';
  if (!r.matchOver) return `Game ${r.games} ${r.won ? 'won' : 'lost'} · the match goes on`;
  return r.matchWon ? 'Match won' : 'Match lost';
}
