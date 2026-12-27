// Forge's limited events: Sealed pools, booster drafts (and Commander and cube drafts, which are
// booster drafts of their sets) and Winston drafts (Socket Forge's protocol, Limited). The server makes each event
// with Forge's own setup and keeps it in Forge's decks folder; this module holds the deck builder's
// logic: the deck taken from the event's pool, and any number of basic lands.

/** The kinds of event to make, and the pool types each offers (Forge's LimitedPoolType names). */
export const NEW_EVENTS = {
  sealed: { title: 'Sealed', store: 'sealed', pools: ['Full', 'Block', 'Prerelease', 'FantasyBlock', 'Custom', 'Import'] },
  booster: { title: 'Booster Draft', store: 'draft', pools: ['Block', 'Full', 'FantasyBlock', 'Custom', 'Chaos', 'Import'] },
  winston: { title: 'Winston Draft', store: 'winston', pools: ['Block', 'Full', 'FantasyBlock', 'Custom', 'Chaos', 'Import'] },
};

/** What each pool type is, for the setup screen. */
export const POOLS = {
  Full: { name: 'Every card', sub: 'Boosters from all of Forge\'s cards' },
  Block: { name: 'A block or set', sub: 'Choose a block, then its packs' },
  Prerelease: { name: 'Prerelease', sub: 'A prerelease kit for an edition' },
  FantasyBlock: { name: 'Fantasy block', sub: 'One of Forge\'s mixes of sets' },
  Custom: { name: 'Cube or custom', sub: 'Forge\'s cubes and custom drafts' },
  Chaos: { name: 'Chaos', sub: 'Every pack from a different set' },
  Import: { name: 'Import a cube', sub: 'From CubeCobra, by its id' },
};

/** How many games a match of drafted decks has at most, unless the leader says otherwise. */
export const EVENT_LENGTH = 3;

/** The kinds of saved event, as the server names them. */
export const EVENT_KINDS = { sealed: 'Sealed', draft: 'Draft', winston: 'Winston' };

/** The basic lands a limited deck adds freely (the server's LimitedPool.BASICS). */
export const BASICS = ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest', 'Wastes'];

/** The deck a limited deck must reach (Forge's Limited deck rules: 40 cards). */
export const MIN_DECK = 40;

const countsOf = list => {
  const m = {};
  for (const c of list ?? []) m[c.name] = (m[c.name] ?? 0) + (c.count ?? 1);
  return m;
};

/**
 * A builder for an event (the server's `limitedEvent`): the pool's cards, one entry per name with its
 * first printing, and the deck as counts by name. The pool is every section; the deck is Main.
 */
export function newBuilder(event) {
  const s = event?.sections ?? {};
  const all = [...(s.Commander ?? []), ...(s.Main ?? []), ...(s.Sideboard ?? [])];
  const cards = {};
  for (const c of all) if (!cards[c.name]) cards[c.name] = { ...c, count: undefined };
  // A Commander draft (the server's commanderDraft): Forge's commanders to choose from, some free.
  const candidates = event?.commanders ?? null;
  for (const c of candidates ?? []) if (!cards[c.name]) cards[c.name] = { ...c };
  return {
    kind: event?.kind, name: event?.name,
    pool: countsOf(all), cards,
    deck: countsOf(s.Main), commander: countsOf(s.Commander),
    candidates, free: new Set((candidates ?? []).filter(c => c.free).map(c => c.name)),
    mainMin: event?.mainMin ?? MIN_DECK,
  };
}

/** The main deck's size: the commanders aren't counted (Forge's Commander draft decks: 59 and a commander). */
export const mainCount = b => Object.values(b.deck).reduce((n, k) => n + k, 0);

/** The commander and partner a Commander draft's deck has, in order. */
export const commandersOf = b => Object.keys(b.commander);

function takeForCommand(b, name) {
  if (b.free?.has(name)) return true;
  if (left(b, name) > 0) return true;
  return removeFromDeck(b, name);
}

/**
 * Makes a card the Commander draft deck's commander, in place of any it had (Forge's
 * CommanderDraftUtil: one of the server's candidates). A drafted one comes out of the deck if the pool
 * has no other; a free one needs no copy. The old partner goes back to the pool.
 */
export function chooseCommander(b, name) {
  if (!b.candidates?.some(c => c.name === name)) return false;
  if (commandersOf(b)[0] === name) return true;
  b.commander = {};
  if (!takeForCommand(b, name)) return false;
  b.commander[name] = 1;
  return true;
}

/** The candidates that can partner the chosen commander (the server's `partners`), or [] when it can't take one. */
export function partnerChoices(b) {
  const first = b.candidates?.find(c => c.name === commandersOf(b)[0]);
  if (!first?.partner) return [];
  return b.candidates.filter(c => (first.partners ?? []).includes(c.name));
}

/** Sets the commander's partner, or takes it away with null. */
export function choosePartner(b, name) {
  const [first, old] = commandersOf(b);
  if (!first) return false;
  if (old) delete b.commander[old];
  if (name == null) return true;
  if (!partnerChoices(b).some(c => c.name === name) || !takeForCommand(b, name)) return false;
  b.commander[name] = 1;
  return true;
}

/** How many of a card are still in the pool, outside the deck. Basic lands are never short. */
export function left(b, name) {
  if (BASICS.includes(name)) return Infinity;
  if (b.free?.has(name) && !b.pool[name]) return 0;
  return (b.pool[name] ?? 0) - (b.deck[name] ?? 0) - (b.commander[name] ?? 0);
}

/** Moves one of a card from the pool into the deck, when one is left. */
export function addToDeck(b, name) {
  if (left(b, name) <= 0) return false;
  b.deck[name] = (b.deck[name] ?? 0) + 1;
  return true;
}

/** Moves one of a card from the deck back to the pool. */
export function removeFromDeck(b, name) {
  if (!b.deck[name]) return false;
  if (--b.deck[name] === 0) delete b.deck[name];
  return true;
}

/** Makes a card from the pool the deck's commander, or back into the pool (a commander draft). */
export function toggleCommander(b, name) {
  if (b.commander[name]) { delete b.commander[name]; return true; }
  if (left(b, name) <= 0 && !(b.deck[name] > 0)) return false;
  if (left(b, name) <= 0) removeFromDeck(b, name);
  b.commander[name] = 1;
  return true;
}

/** The pool's cards outside the deck, in order of name: [{ ...card, count }]. */
export function poolLeft(b) {
  return Object.keys(b.pool).filter(n => !BASICS.includes(n) || b.pool[n] > (b.deck[n] ?? 0))
    .map(n => ({ ...b.cards[n], count: BASICS.includes(n) ? b.pool[n] - (b.deck[n] ?? 0) : left(b, n) }))
    .filter(c => c.count > 0)
    .sort((x, y) => (x.mv ?? 0) - (y.mv ?? 0) || x.name.localeCompare(y.name));
}

/** The deck's cards: [{ ...card, count }], by mana value. Basic lands not in the pool have only their name. */
export function deckCards(b) {
  return Object.entries(b.deck).map(([name, count]) => ({ ...(b.cards[name] ?? { name, group: 'land' }), name, count }))
    .sort((x, y) => (x.group === 'land') - (y.group === 'land') || (x.mv ?? 0) - (y.mv ?? 0) || x.name.localeCompare(y.name));
}

/** The saveLimited message for the builder. */
export function limitedDeck(b) {
  const list = m => Object.entries(m).filter(([, n]) => n > 0).map(([name, count]) => ({ name, count }));
  return { main: list(b.deck), commander: list(b.commander) };
}

/** The run's line for the end screen: "Round 2 of 3 · 1–0". */
export function runLine(run) {
  if (!run) return '';
  return `Round ${run.round} of ${run.rounds} · ${run.wins}–${run.losses}`;
}

/** Whether the end screen offers the run's next round. */
export const hasNextRound = run => !!run && run.played && run.round < run.rounds;

// ---------- Drafting (DraftScreen) ----------
// While drafting, the picks go to the deck; clicking one sends it to the sideboard, and clicking it
// there brings it back, as Arena's draft does. The sideboard is the client's own: { name: count }.
// When the draft ends, the deck builder starts with the picks outside it (startDeck).

/** The draft's header: "Pack 2 of 3 · Pick 4 · 11 cards", or a Winston draft's pile. */
export function draftTitle(d) {
  if (!d) return '';
  if (d.waiting) return `Pack ${d.round} of ${d.rounds} · waiting for a pack`;
  const n = d.pack?.length ?? 0;
  const cards = `${n} card${n === 1 ? '' : 's'}`;
  if (d.draft === 'winston') return `Pile ${d.pile} of ${d.piles} · ${cards} · ${d.deckLeft} left in the deck`;
  return `Pack ${d.round} of ${d.rounds} · Pick ${d.pick} · ${cards}`;
}

/** What identifies the pack or pile on show, so a choice made in one isn't carried to the next. */
export const packKey = d => !d ? '' : d.draft === 'winston' ? `w${d.pile}:${d.deckLeft}:${d.pack?.length}` : d.waiting ? `b${d.round}:wait` : `b${d.round}:${d.pick}:${d.pack?.length}`;

// ---------- The table of a draft with other players ----------

/**
 * The table in passing order, from this seat: [{ name, ai, packs, away, auto, me, next, from }],
 * `next` the seat this round's packs go to and `from` the one they come from.
 */
export function tableSeats(d) {
  const t = d?.table;
  if (!t?.seats?.length) return [];
  const n = t.seats.length;
  const step = d.pass === 'right' ? -1 : 1;
  const next = (t.me + step + n) % n, from = (t.me - step + n) % n;
  return t.seats.map((s, i) => ({ ...s, me: i === t.me, next: i === next && i !== t.me, from: i === from && i !== t.me }));
}

/** Seconds left on this pick's timer (the server's `pickEnds`, epoch ms), or null without one. */
export function secondsLeft(d, now = Date.now()) {
  if (!d?.pickEnds) return null;
  return Math.max(0, Math.ceil((d.pickEnds - now) / 1000));
}

/** Whether a booster draft's pack is the first of its round (the round's banner shows). */
export const roundStart = d => !!d && d.draft !== 'winston' && d.pick === 1;

/** The player's draft notes (the server's `notes`, Conspiracy's cards): [{ card, text }], by card name. */
export function draftNotes(d) {
  return Object.entries(d?.notes ?? {}).filter(([, v]) => v?.length)
    .map(([card, v]) => ({ card, text: v.join(', ') }))
    .sort((a, b) => a.card.localeCompare(b.card));
}

/** The draft's picks, every section, one entry per printing with its count. */
export function draftPicks(d) {
  const s = d?.picked ?? {};
  return [...(s.Commander ?? []), ...(s.Main ?? []), ...(s.Sideboard ?? [])].map(c => ({ ...c, count: c.count ?? 1 }));
}

/**
 * The picks split between the deck and the sideboard: { deck, side }, each [{ ...card, count }].
 * A name's sideboarded copies come off its printings in order.
 */
export function splitPicks(picks, side = {}) {
  const deck = [], board = [];
  const owed = { ...side };
  for (const c of picks) {
    const off = Math.min(c.count, owed[c.name] ?? 0);
    if (off) { owed[c.name] -= off; board.push({ ...c, count: off }); }
    if (c.count > off) deck.push({ ...c, count: c.count - off });
  }
  return { deck, side: board };
}

const picksOf = (picks, name) => picks.filter(c => c.name === name).reduce((n, c) => n + c.count, 0);

/** Moves one copy of a pick to the sideboard, when the deck has one. */
export function sideboardOne(side, picks, name) {
  if ((side[name] ?? 0) >= picksOf(picks, name)) return false;
  side[name] = (side[name] ?? 0) + 1;
  return true;
}

/** Moves one copy of a pick from the sideboard back to the deck. */
export function deckOne(side, name) {
  if (!side[name]) return false;
  if (--side[name] === 0) delete side[name];
  return true;
}

/**
 * Starts a just-drafted event's deck with every pick the player kept out of the sideboard while
 * drafting. Only a deck with nothing in it yet. True when it put cards in.
 */
export function startDeck(b, side = {}) {
  if (Object.keys(b.deck).length || Object.keys(b.commander).length) return false;
  let any = false;
  for (const [name, n] of Object.entries(b.pool)) {
    const k = n - (side[name] ?? 0);
    if (k > 0) { b.deck[name] = k; any = true; }
  }
  return any;
}

// ---------- The deck builder's pool ----------

/** The colour buttons of the pool's filter: WUBRG, then colourless. */
export const POOL_COLORS = [['W', 'White'], ['U', 'Blue'], ['B', 'Black'], ['R', 'Red'], ['G', 'Green'], ['C', 'Colourless']];

/**
 * Whether a pool card fits the builder's filter: its name or type has the text, and, with colours
 * chosen, it has one of them (C: it has none).
 */
export function fitsPool(c, { query = '', colors = [] } = {}) {
  const q = query.trim().toLowerCase();
  if (q && !c.name.toLowerCase().includes(q) && !(c.type ?? '').toLowerCase().includes(q)) return false;
  if (!colors.length) return true;
  const own = c.colors ?? '';
  return colors.some(x => x === 'C' ? !own : own.includes(x));
}

/** Where the large preview of a hovered card goes: beside the card, inside the window. */
export function previewSpot(rect, view, size = { w: 300, h: 420 }) {
  const left = rect.right + 12 + size.w <= view.width ? rect.right + 12 : Math.max(8, rect.left - 12 - size.w);
  const top = Math.min(Math.max(8, rect.top + rect.height / 2 - size.h / 2), view.height - size.h - 8);
  return { left, top: Math.max(8, top) };
}
