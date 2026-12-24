// The player's lobby: what the server says of it, and what its leader and its players do there.
import { store, toast } from '../store.js';
import { attempt, on, ownRequest, request } from '../connection.js';
import { aiDeck, gameOf, setupOf } from './games.js';
import { leaveTable, playOn } from '../game/match.js';
import { firstDraft, savedOptions } from '../drafts/draftChoices.js';
import { asDecklist, inBrowser, onOwnServer, ownId, readDecks } from '../decks/browserDecks.js';

/** This player, as the lobby lists them, or null. */
export const me = () => store.lobby?.players.find(p => p.id === store.player) ?? null;
/** This player's seat in the lobby, or null. */
export const mySeat = () => store.lobby?.seats.find(s => s.player && s.player === store.player) ?? null;
export const leads = () => !!store.lobby && store.lobby.leader === store.player;
/** The lobby's game (games.js). */
export const lobbyGame = () => gameOf(store.lobby, store.welcome?.modes);

/**
 * Opens a lobby for a menu tile's game, with Forge's AI in the other seats. A leader who has company
 * changes the game of the lobby they are in, so nobody has to join again.
 */
export async function openGame(picker) {
  if (!store.decks.length) await attempt('listDecks');
  const { setup, seats, teams } = setupOf(picker);
  store.lobbyProblem = null;
  try {
    if (setup.draft) {
      await request('draftChoices');
      setup.draft = firstDraft(store.draftChoices, setup.draft, savedOptions());
    }
    const company = leads() && store.lobby.state === 'setup' && store.lobby.players.length > 1;
    if (company) await request('changeLobby', { seats: Math.max(seats, takenSeats()), setup });
    else {
      if (store.lobby) await request('leaveLobby');
      store.myDeck = null;
      await request('createLobby', { open: false, seats, setup });
    }
    await fillSeats(teams);
    store.screen = 'lobby';
  } catch (error) { toast(error.message, 'error'); }
}

const takenSeats = () => Math.max(...store.lobby.seats.filter(s => s.player).map(s => s.seat + 1), 1);

/** Gives the seats without a player to Forge's AI, if it can play the game, and everyone their team. */
async function fillSeats(teams) {
  const game = lobbyGame();
  const ai = game.added?.forgeAi !== false;
  for (const s of store.lobby.seats) {
    const change = {
      ...(!s.player && ai ? { for: 'ai', deck: aiDeck(game, store.decks) } : {}),
      ...((s.team ?? null) !== (teams?.[s.seat] ?? null) ? { team: teams?.[s.seat] ?? null } : {}),
    };
    if (Object.keys(change).length) await request('changeSeat', { seat: s.seat, ...change });
  }
}

/** Joins an open lobby ({ lobby: its id }) or one by its invite code ({ code }). */
export async function joinLobby(which) {
  try {
    if (store.lobby) await request('leaveLobby');
    await request('joinLobby', which);
    store.myDeck = null;
    if (!store.decks.length) attempt('listDecks');
    store.screen = 'lobby';
  } catch (error) { toast(error.message, 'error'); }
}

export async function leaveLobby(to = 'menu') {
  if (store.lobby) await attempt('leaveLobby');
  store.screen = to;
}

/** Changes the lobby's setup: only the fields given. */
export const changeSetup = setup => attempt('changeLobby', { setup });
export const changeOption = (id, value) => changeSetup({ options: { ...(store.lobby.setup.options ?? {}), [id]: value } });
export const changeSeat = (seat, change) => attempt('changeSeat', { seat, ...change });

/** Changes the format of the lobby's game. Forge's AIs get decks for it. */
export async function changeFormat(mode) {
  if (!await changeSetup({ mode })) return;
  const game = lobbyGame();
  for (const s of store.lobby.seats) if (s.for === 'ai') await changeSeat(s.seat, { deck: aiDeck(game, store.decks) });
}

/** Gives a seat to a player or to Forge's AI, or closes it. In a saved tournament a place keeps its deck. */
export function seatFor(seat, who) {
  return changeSeat(seat, who === 'ai' && !store.lobby.resumes ? { for: 'ai', deck: aiDeck(lobbyGame(), store.decks) } : { for: who });
}

/** Who could play on in someone's seat during a match: everyone in the lobby without a seat. */
export const canTakeOver = () => store.lobby.players.filter(p => p.here && !store.lobby.seats.some(s => s.player === p.id));

/** One more seat, for Forge's AI, or for a player where it can't play. */
export async function addSeat() {
  const closed = store.lobby.seats.find(s => s.for === 'closed');
  const seat = closed?.seat ?? store.lobby.seats.length;
  if (!closed && !await attempt('changeLobby', { seats: seat + 1 })) return;
  seatFor(seat, lobbyGame().added?.forgeAi === false ? 'player' : 'ai');
}

/** The leader watches instead: Forge's AI takes their seat. */
export async function watchInstead() {
  const mine = mySeat();
  if (mine && await attempt('takeSeat', { seat: null })) seatFor(mine.seat, 'ai');
}

/** Sits down in a seat, which the leader can also take back from Forge's AI. */
export async function sitDown(seat) {
  if (store.lobby.seats[seat].for !== 'player' && !await attempt('changeSeat', { seat, for: 'player' })) return;
  attempt('takeSeat', { seat });
}

/** A deck that the lobby's server doesn't have goes to it by its cards. */
async function sendable(deck) {
  if (inBrowser(deck)) return asDecklist(readDecks().find(d => d.id === deck));
  return onOwnServer(deck) ? asDecklist(await ownRequest('getDeck', { id: ownId(deck) })) : deck;
}

/**
 * Chooses this player's deck: a listed deck's id, `random`, or a deck by its cards. When it breaks the
 * game's rules, the lobby shows why, and its leader can allow it.
 */
export async function chooseMyDeck(deck) {
  store.lobbyProblem = null;
  try {
    await request('chooseDeck', { deck: await sendable(deck) });
    store.myDeck = typeof deck === 'string' ? deck : null;
    // The leader is ready by starting the game. Everyone else has nothing left to do but say so.
    if (!leads() && mySeat()) attempt('ready', { ready: true });
  } catch (error) { problem(error, () => chooseMyDeck(deck)); }
}

/** Chooses the deck of a seat of Forge's AI, or of one that a player has. */
export async function chooseSeatDeck(seat, deck) {
  store.lobbyProblem = null;
  try { await request('changeSeat', { seat, deck }); } catch (error) { problem(error, () => chooseSeatDeck(seat, deck)); }
}

/** Starts the lobby's game, draft or tournament. */
export async function startLobby() {
  store.lobbyProblem = null;
  try { await request('startGame'); } catch (error) { problem(error, startLobby); }
}

/** The match's next game, or the tournament's next round. */
export const nextGame = () => attempt('nextGame');

function problem(error, again) {
  if (error.code === 'illegalDeck') store.lobbyProblem = { message: error.message, again: leads() ? again : null };
  else toast(error.message, 'error');
}

/** The leader lets everyone play with decks that break the rules, and what was refused is tried again. */
export async function allowAnyDeck() {
  const again = store.lobbyProblem?.again;
  if (await changeSetup({ allowIllegal: true })) again?.();
}

on('lobbies', m => { store.lobbies = m.lobbies; });
on('lobby', m => {
  if (store.lobby?.id !== m.id) Object.assign(store, { chat: [], chatSeenId: 0, mode: { notes: [], questions: [] }, drafted: null });
  const same = store.lobby?.id === m.id, before = same ? mySeat() : null;
  store.lobby = m;
  if (same && m.state === 'playing') handedOver(before);
});

/** The leader gave this player's seat to someone else during a game, or someone else's to them. */
function handedOver(before) {
  if (!before && mySeat()) { playOn(); toast('You play on in this seat.'); }
  const next = before && !mySeat() && store.lobby.players.find(p => p.id === store.lobby.seats[before.seat].player);
  if (next) { leaveTable(); toast(`${next.name} plays on in your seat.`); }
}
on('leftLobby', m => {
  Object.assign(store, { lobby: null, myDeck: null, drafted: null, draft: null, lobbyProblem: null, chat: [], mode: { notes: [], questions: [] } });
  if (m.reason !== 'left') toast(m.reason === 'removed' ? 'You were removed from the lobby.' : 'The lobby was closed.');
  if (['lobby', 'draft', 'tournament', 'dealing'].includes(store.screen) || (store.screen === 'picker' && store.gallery?.back === 'lobby')) store.screen = 'menu';
});
on('modeNotes', m => { store.mode = { notes: m.notes, questions: m.questions }; });
// A page that comes back to the server is still in its lobby, or in the game there.
on('welcome', () => { store.lobby = null; });
