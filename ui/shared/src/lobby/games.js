// The games a lobby can play. A menu tile says what it opens (menus/menu.js `picker`), and `setupOf`
// makes the server's lobby setup of it. `gameOf` reads a lobby's setup back, for the leader and for
// everyone who joined: what the game is called, which decks it takes and what the seats need.
import { DECK_FORMATS, formatName, formatsOfKinds } from '../decks/deckFormats.js';
import { dealsDecks } from './variants.js';

/** The most players in one game. A draft takes 8 and a tournament 16. */
export const MAX_SEATS = { game: 6, draft: 8, tournament: 16 };

/** How many games a match can have, with what that is called. */
export const LENGTHS = [[1, 'One game'], [3, 'Best of 3'], [5, 'Best of 5']];

const base = { kind: 'game', allowIllegal: false, twoHeadedGiant: false, sharedTeamTurns: false, variants: [], games: 1, sideboarding: true };

/** What a tile's game is to the server: { setup, seats, teams }. `teams` is each seat's team, when it has them. */
export function setupOf(picker) {
  const seats = picker.seats ?? (picker.teams ? 4 : 1 + (picker.opponents ?? picker.minOpponents ?? 1));
  const setup = {
    ...base, mode: picker.mode ?? picker.format ?? 'constructed',
    ...(picker.kind ? { kind: picker.kind } : {}),
    ...(picker.allowIllegal ? { allowIllegal: true } : {}),
    ...(picker.table === '2hg' ? { twoHeadedGiant: true, sharedTeamTurns: true } : {}),
    ...(picker.variants?.length ? { variants: [...picker.variants] } : {}),
    ...(picker.options ? { options: { ...picker.options } } : {}),
    ...(picker.tournament ? { tournament: { ...picker.tournament } } : {}),
    ...(picker.draft ? { draft: { ...picker.draft } } : {}),
  };
  return { setup, seats, teams: picker.teams ? [0, 0, 1, 1] : null };
}

const COMMANDER_MODES = new Set(DECK_FORMATS.filter(f => f.kind === 'commander').map(f => f.code).concat('commanderDraft'));
/** The formats of ours, which an extension brings. */
const OURS = new Set(['creaturefeature', 'paupercommander', 'pendragon']);
const VARIANT_NAMES = { archenemy: 'Archenemy', rumble: 'Archenemy Rumble', planechase: 'Planechase', vanguard: 'Vanguard', momir: 'Momir Basic', mojhosto: 'MoJhoSto' };

/**
 * A lobby's game: { mode, added, name, title, commander, dealt, one, filter, any, accepts, min, max }.
 * `added` is the extension's mode, if it is one. `dealt` is for a game that brings its own decks, and
 * `one` for a game that is always played once. The decks it takes are those for `filter` (a format's
 * code), or `any` deck of its kind, or those for the formats in `accepts` that the player ticks.
 */
export function gameOf(lobby, modes = []) {
  const setup = lobby?.setup ?? {};
  const mode = setup.mode ?? 'constructed';
  const added = modes?.find(m => m.id === mode) ?? null;
  const commander = added ? (added.base ?? 'constructed') === 'commander' : COMMANDER_MODES.has(mode);
  const variants = setup.variants ?? [];
  const drafted = !!lobby?.drafted;
  const seats = lobby?.seats?.filter(s => s.for !== 'closed') ?? [];
  const name = drafted ? 'Drafted decks' : added?.name ?? (setup.allowIllegal && ['constructed', 'commander'].includes(mode) ? 'Kitchen Table' : formatName(mode));
  const teams = !setup.twoHeadedGiant && new Set(seats.map(s => s.team).filter(t => t !== undefined)).size > 1;
  const table = setup.kind === 'tournament' ? 'Tournament' : setup.kind === 'draft' ? 'Booster draft'
    : setup.twoHeadedGiant ? 'Two-Headed Giant' : teams ? 'Team vs. Team' : variants.map(v => VARIANT_NAMES[v]).join(', ') || null;
  return {
    mode, added, name, commander, teams: teams || !!setup.twoHeadedGiant, drafted,
    title: table && table !== name ? (setup.kind === 'draft' ? table : `${table} · ${name}`) : name,
    dealt: !!added?.dealsDecks || dealsDecks(variants), one: !!added?.oneGame,
    ...decksOf(added, mode, setup, commander),
    ...sizeOf(added, setup.kind, commander),
  };
}

function decksOf(added, mode, setup, commander) {
  if (setup.allowIllegal && !added) return { filter: null, any: true, accepts: null };
  // A mode of a format's own, and BANG!, whose leader chooses a format with an option of that name.
  const code = DECK_FORMATS.some(f => f.code === mode) ? mode : added && DECK_FORMATS.some(f => f.code === setup.options?.format) ? setup.options.format : null;
  if (code === 'constructed') return { filter: null, any: false, accepts: null, legal: 'constructed' };
  if (code) return { filter: code, any: false, accepts: null };
  const kind = commander ? 'commander' : 'constructed';
  return { filter: null, any: false, accepts: { offer: formatsOfKinds([kind]), first: commander ? ['commander'] : undefined, key: `lobby:${mode}` } };
}

function sizeOf(added, kind = 'game', commander) {
  if (kind !== 'game') return { min: kind === 'tournament' ? 3 : 2, max: MAX_SEATS[kind] };
  if (added?.seats) return { min: added.seats.length, max: added.seats.length };
  return { min: added?.players?.min ?? (added ? 1 : 2), max: Math.min(added?.players?.max ?? MAX_SEATS.game, MAX_SEATS.game) };
}

/** Modes that differ only in the kind of deck they take, which the lobby offers side by side. */
const TWINS = [['constructed', 'commander'], ['horde', 'horde-commander']];

/** The two modes the leader can switch between here, by the kind of deck: [{ mode, label }], or none. */
export function twinsOf(game, setup) {
  if (game.drafted || (setup.kind ?? 'game') !== 'game') return [];
  const pair = TWINS.find(t => t.includes(game.mode));
  if (!pair || (!game.added && !setup.allowIllegal)) return [];
  return [{ mode: pair[0], label: 'Constructed decks' }, { mode: pair[1], label: 'Commander decks' }];
}

/**
 * The formats a tournament can be in: [{ mode, name }]. Those are Forge's own, and the extensions' modes
 * that say so. A drafted tournament has the draft's decks.
 */
export function tournamentFormats(game, setup, modes = []) {
  if (game.drafted || setup.kind !== 'tournament') return [];
  const formats = DECK_FORMATS.filter(f => f.kind !== 'hordedeck').map(f => ({ mode: f.code, name: f.name, added: modes?.find(m => m.id === f.code) }));
  const others = (modes ?? []).filter(m => m.tournaments && !formats.some(f => f.mode === m.id)).map(m => ({ mode: m.id, name: m.name, added: m }));
  return [...formats, ...others].filter(f => (OURS.has(f.mode) || f.added ? f.added?.tournaments : true)).map(({ mode, name }) => ({ mode, name }));
}

/** The place of a saved tournament that a seat of the lobby going on with it has: { name, deck }, or null. */
export const placeOf = (lobby, seat) => (lobby?.resumes ? lobby.tournament?.players[seat] ?? null : null);

/** Whether the listed deck `d` belongs in the game's gallery. `accept` are the formats the player ticked. */
export function takes(game, d, accept = null) {
  const kind = d.format ?? 'constructed';
  if (kind !== (game.commander ? 'commander' : 'constructed')) return false;
  if (game.any) return true;
  if (game.legal) return (d.legal ?? []).includes(game.legal);
  if (game.filter) return (d.formats ?? d.legal ?? []).includes(game.filter);
  return !accept || (d.formats ?? [kind]).some(c => accept.includes(c));
}

/**
 * The deck to give a seat of Forge's AI: `random` leaves it to the server, which knows Forge's own
 * formats. For a format of ours that is a random deck of the ones made for it.
 */
export function aiDeck(game, decks, random = Math.random) {
  if (!game.added || !game.filter) return 'random';
  const fitting = decks.filter(d => takes(game, d));
  return fitting.length ? fitting[Math.floor(random() * fitting.length)].id : 'random';
}

/** The options of a mode that show now, in groups with a heading: [{ name, options }]. */
export function optionGroups(added, values = {}) {
  const value = o => values[o.id] ?? o.default;
  const all = Object.fromEntries((added?.options ?? []).map(o => [o.id, value(o)]));
  const groups = [];
  for (const option of added?.options ?? []) {
    if (!Object.entries(option.when ?? {}).every(([id, v]) => all[id] === v)) continue;
    const name = option.group ?? null;
    let group = groups.find(g => g.name === name);
    if (!group) groups.push(group = { name, options: [] });
    group.options.push({ ...option, value: value(option) });
  }
  return groups;
}

/** One line about who plays: "4 players · 2 people, 2 Forge AI". */
export function tableLine(lobby) {
  const seats = lobby.seats.filter(s => s.for !== 'closed');
  const people = seats.filter(s => s.player).length, ai = seats.filter(s => s.for === 'ai').length, free = seats.length - people - ai;
  const parts = [people && `${people} ${people === 1 ? 'person' : 'people'}`, ai && `${ai} Forge AI`, free && `${free} free ${free === 1 ? 'seat' : 'seats'}`].filter(Boolean);
  return `${seats.length} players · ${parts.join(', ')}`;
}

/** What still keeps the leader from starting, in words, or '' when nothing does. */
export function missing(lobby, game, me) {
  const seats = lobby.seats.filter(s => s.for !== 'closed');
  if (seats.length < game.min) return `This needs at least ${game.min} players.`;
  if (seats.length > game.max) return `This takes at most ${game.max} players.`;
  if (game.added?.forgeAi === false && seats.some(s => s.for === 'ai')) return `Forge's AI can't play ${game.name}.`;
  const free = seats.filter(s => s.for === 'player' && !s.player).length;
  if (free) {
    const ai = game.added?.forgeAi === false ? '' : free === 1 ? ", or give it to Forge's AI" : ", or give them to Forge's AI";
    return free === 1 ? `A seat is free: invite someone${ai}.` : `${free} seats are free: invite people${ai}.`;
  }
  const decks = !game.dealt && !lobby.resumes && lobby.setup.kind !== 'draft';
  for (const s of seats) {
    const p = lobby.players.find(x => x.id === s.player);
    if (!p) continue;
    if (decks && !p.deck) return p.id === me ? 'Choose your deck.' : `Waiting for ${p.name} to choose a deck.`;
    if (p.id !== me && !p.ready) return `Waiting for ${p.name} to be ready.`;
  }
  return '';
}
