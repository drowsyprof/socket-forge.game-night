// Forge's Planar Conquest (Socket Forge's protocol, Planar Conquest). The server keeps the conquest in Forge's own
// saves and does what Forge's screens do; this module holds the client's logic: the plane's map as
// rows to draw, the rewards after a battle as lines to read, and the commander's deck as a builder
// (limited.js) over the cards the conquest has unlocked.
import { newBuilder } from '../drafts/limited.js';

/** The badges an event earns, by tier (Forge's PW_BADGE_COMMON... images). */
export const TIERS = ['Common', 'Uncommon', 'Rare', 'Mythic'];

/** The hub's tabs, in Forge's conquest menu order (ConquestMenu). */
export const TABS = [
  { id: 'map', label: 'The Multiverse' },
  { id: 'aether', label: 'The Aether' },
  { id: 'commanders', label: 'Commanders' },
  { id: 'planeswalkers', label: 'Planeswalkers' },
  { id: 'collection', label: 'Collection' },
  { id: 'planeswalk', label: 'Planeswalk' },
  { id: 'stats', label: 'Statistics' },
];

/** Forge's variants an event plays with, by the codes the server sends (GameType names in lower case). */
const VARIANTS = { commander: 'Commander', planechase: 'Planechase', vanguard: 'Vanguard', planeswalker: 'Planeswalker', archenemy: 'Archenemy' };
export const variantNames = codes => (codes ?? []).map(c => VARIANTS[c] ?? c.charAt(0).toUpperCase() + c.slice(1));

/** The event at a square of the map, or null. */
export function eventAt(state, loc) {
  if (!state?.events || !loc) return null;
  return state.events.find(e => e.region === loc.region && e.row === loc.row && e.col === loc.col) ?? null;
}

/** The event where the planeswalker stands. */
export const hereEvent = state => eventAt(state, state?.location);

export const isHere = (state, e) => !!state?.location && e.region === state.location.region && e.row === state.location.row && e.col === state.location.col;

/**
 * The map as Forge draws it, top to bottom: the last region first, each region's top row first, its
 * squares left to right. Each row is { region, row, regionName, first (the region's top row), cells }.
 */
export function mapRows(state) {
  const p = state?.plane;
  if (!p) return [];
  const out = [];
  for (let region = p.regions.length - 1; region >= 0; region--) {
    for (let row = p.rows - 1; row >= 0; row--) {
      const cells = [];
      for (let col = 0; col < p.cols; col++) cells.push(eventAt(state, { region, row, col }));
      out.push({ region, row, regionName: p.regions[region]?.name ?? '', first: row === p.rows - 1, cells });
    }
  }
  return out;
}

/** Whether the planeswalker can travel to a square: one conquered or next to one (Forge's path finder). */
export const canTravel = (state, e) => !!e && e.status !== 'fog' && !isHere(state, e);

/** The commander the conquest battles with. */
export const selectedCommander = state => state?.commanders?.find(c => c.selected) ?? null;

/** What the Chaos Wheel's outcomes are called (Forge's ChaosWheelOutcome, in lower case). */
export const WHEEL = {
  booster: 'a booster', double_booster: 'two boosters', shards: 'Aether shards', double_shards: 'double Aether shards',
  planeswalk: 'planeswalk emblems', chaos: 'a chaos battle',
};

/** One reward step from the server (conquestRewards) as a heading and a line. */
export function stepText(s) {
  switch (s.kind) {
    case 'badge': return { title: `${TIERS[s.tier] ?? 'Common'} badge`, line: `Event conquered. ${s.emblems} planeswalk ${s.emblems === 1 ? 'emblem' : 'emblems'}.` };
    case 'commander': return { title: `${s.region} conquered`, line: s.shards ? `${s.card.name} again: ${s.shards} shards instead.` : `New commander: ${s.card.name}.` };
    case 'wheel': return { title: 'The Chaos Wheel', line: `It lands on ${WHEEL[s.outcome] ?? s.outcome}.` };
    case 'booster': return { title: s.of > 1 ? `Booster ${s.n} of ${s.of}` : 'A booster', line: `${s.cards.length} cards.` };
    case 'shards': return { title: 'Aether shards', line: s.duplicates ? `${s.amount} shards for the cards you already had.` : `${s.amount} shards.` };
    case 'emblems': return { title: 'Planeswalk emblems', line: `${s.amount} bonus emblems.` };
    case 'allPlanes': return { title: 'Every plane unlocked', line: 'With every plane open to you, chaos comes instead.' };
    case 'chaos': return { title: 'Chaos approaches', line: 'A chaos battle waits: the best of three against a Quest duelist.' };
    default: return { title: s.kind, line: '' };
  }
}

/** Shard cost or value of the selected collection cards, and the line for the button. */
export function exchangeTotal(cards, exile) {
  const total = cards.reduce((n, c) => n + (exile ? c.value ?? 0 : c.cost ?? 0), 0);
  const what = cards.length === 1 ? '1 card' : `${cards.length} cards`;
  return { total, label: `${exile ? 'Exile' : 'Retrieve'} ${what} for ${total} shards` };
}

/** A card's identity for the server: name, set and art. */
export const cardRef = c => ({ name: c.name, set: c.set, art: c.art });

/** The colour letters a filter toggles, WUBRG order. */
export function toggleColor(colors, letter) {
  const has = colors.includes(letter);
  return 'WUBRG'.split('').filter(l => l === letter ? !has : colors.includes(l)).join('');
}

/**
 * A deck builder (limited.js) for a commander's deck (the server's conquestDeck): the pool is the
 * deck and the unlocked cards outside it; the commander stays.
 */
export function deckBuilder(d) {
  const b = newBuilder(d);
  b.fixedCommander = true;
  b.commanderCard = d.commander;
  return b;
}

/** The saveConquestDeck message for a builder. */
export function conquestMain(b) {
  return Object.entries(b.deck).filter(([, n]) => n > 0).map(([name, count]) => ({ name, count }));
}

/** The main deck's size: the commander isn't counted (Forge's Planar Conquest decks: 40 cards and a commander). */
export const mainSize = b => Object.values(b.deck).reduce((n, k) => n + k, 0);

/** The end screen's buttons for a battle (conquestResult): Forge's own labels, by code. */
export function resultButtons(result) {
  if (!result || result.done) return [];
  return (result.actions ?? []).map(a => ({ code: a.code, label: a.label || { quit: 'Quit', retry: 'Retry', continue: 'Continue' }[a.code] || a.code, primary: a.code !== 'retry' }));
}
