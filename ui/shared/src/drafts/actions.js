// Drafts and Limited: the lobby's draft, and the admin's own Sealed pools and drafts against Forge's
// AI, which Forge keeps as its limited events. limited.js has what the deck builder works out.
import { store, toast } from '../store.js';
import { attempt, on, request } from '../connection.js';
import { playGame } from '../game/match.js';
import { leaveQuestDraft } from '../quest/actions.js';
import { chooseMyDeck } from '../lobby/lobbies.js';
import { readChoices } from './draftChoices.js';

// ---------- A draft in the lobby ----------

/** The pack to pick from as the draft screen shows it, with the lobby's seats around the table. */
export function lobbyPack(m, lobby, player, now = Date.now()) {
  const seats = lobby?.seats.filter(s => s.for !== 'closed') ?? [];
  const mine = seats.findIndex(s => s.player === player);
  const table = seats.map(s => {
    const p = lobby.players.find(x => x.id === s.player);
    return { name: p?.name ?? s.name ?? 'Forge AI', ai: s.for === 'ai', packs: s.packs ?? 0, away: !!p && !p.here };
  });
  return {
    draft: 'booster', lobby: m.lobby, product: m.product, round: m.round, rounds: m.rounds, pick: m.pick, pass: m.pass, picked: m.picked,
    pack: m.pack.map((c, i) => ({ ...c, i })), waiting: !m.pack.length, players: seats.length, table: mine < 0 ? null : { me: mine, seats: table },
    ...(m.seconds !== undefined ? { pickEnds: now + m.seconds * 1000, pickSeconds: store.lobby?.setup.draft?.pickSeconds || 60 } : {}),
  };
}

on('draftPack', m => {
  if (store.draft?.lobby !== m.lobby) store.limited.side = {};
  store.draft = lobbyPack(m, store.lobby, store.player);
  if (['lobby', 'dealing', 'picker', 'limitedBuild'].includes(store.screen)) store.screen = 'draft';
});
// Others pick meanwhile, which only the lobby says.
on('lobby', m => {
  if (!store.draft?.lobby) return;
  if (m.state !== 'playing') { store.draft = null; if (store.screen === 'draft') store.screen = 'lobby'; } else store.draft.table = lobbyPack({ ...store.draft, pack: [] }, m, store.player).table;
});
on('draftedDeck', m => {
  const first = !store.drafted;
  store.drafted = { ...m, new: first };
  store.draft = null;
  if (first && ['draft', 'lobby'].includes(store.screen)) buildDrafted();
});

/** Opens the deck builder on what the player drafted in the lobby. */
export function buildDrafted() {
  store.limited.event = { ...store.drafted, lobby: true };
  store.screen = 'limitedBuild';
}

/** Saves the deck the player built from their draft: the lobby plays with it. */
export function saveDrafted({ name, main, commander }) {
  return chooseMyDeck({ name, sections: { Main: main, ...(commander?.length ? { Commander: commander } : {}) } });
}

on('draftChoices', m => { store.draftChoices = readChoices(m); });
on('boosterSets', m => { store.boosterSets = m.sets; });

// ---------- Against Forge's AI ----------

const LIMITED = { screen: 'limited', label: 'Back to Limited' };

/** Opens Limited for a kind of event (limited.js NEW_EVENTS), or null for only the saved ones. */
export function openLimited(kind) {
  Object.assign(store.limited, { kind, returnTo: null, illegal: null });
  store.screen = 'limited';
  attempt('limitedEvents');
}

/** Has Forge make a limited event. It asks what it needs to know, and then a draft begins or the pool is there. */
export async function startLimited(kind, pool, block = null) {
  Object.assign(store.limited, { making: true, side: {} });
  store.draft = null;
  store.screen = 'dealing';
  try { await request('startLimited', { kind, pool, ...(block ? { block } : {}) }); } catch (error) {
    leaveLimited();
    if (error.code !== 'setupCancelled') toast(error.message, 'error');
  }
}

function leaveLimited() {
  store.limited.making = false;
  store.draft = null;
  if (['dealing', 'draft'].includes(store.screen)) store.screen = store.limited.returnTo ?? 'limited';
}

/** Picks a card of the pack, by its place there. */
export function pickCard(i) {
  const d = store.draft;
  if (!d.lobby) { attempt('draftPick', { i }); return; }
  // The time can run out as the player clicks, and then the pack has gone on without them.
  request('pickCard', { round: d.round, pick: d.pick, index: i }).catch(error => { if (error.code !== 'latePick') toast(error.message, 'error'); });
}

/** Winston: takes the pile, or passes it. */
export const takePile = take => attempt('draftPick', { take });

/** Gives up what is being set up: Forge's questions, a draft against its AI, or a deal of packets. */
export function cancelSetup() {
  attempt('cancelSetup');
  store.asks = store.asks.filter(a => !a.setup);
  if (store.quest.drafting) leaveQuestDraft();
  else if (store.limited.making || store.screen === 'draft') leaveLimited();
  // A question of a conquest leaves its screens where they are.
  else if (store.screen === 'dealing') store.screen = 'sealed';
}

/** Plays an event's deck against its AI decks: one game (against `opponent`, or a random one), or a run of `rounds`. */
export async function playLimited(kind, name, options = {}) {
  store.limited.illegal = null;
  try { await playGame('playLimited', { kind, name, ...options }, LIMITED); } catch (error) {
    if (error.code === 'illegalDeck') store.limited.illegal = { message: error.message, msg: { kind, name, ...options } };
    else toast(error.message, 'error');
  }
}

/** The run's next round. */
export const nextRound = () => playGame('limitedNext', {}, LIMITED).catch(error => toast(error.message, 'error'));

/** Ends the run and goes back to the events. */
export function quitRun() {
  attempt('limitedQuit');
  store.limited.run = null;
  store.gameOver = null;
  openLimited(null);
}

/** Opens Jumpstart's products. */
export function openSealed() { store.screen = 'sealed'; attempt('listBlocks'); }

/** Deals packets of a Jumpstart product and plays. Forge asks for the player's own packets. */
export async function startSealed(block, opponents) {
  store.screen = 'dealing';
  store.after = { screen: 'sealed', label: 'Back to Jumpstart' };
  store.gauntlet = null;
  try { await request('startSealed', { block, opponents }); } catch (error) {
    if (['dealing', 'match'].includes(store.screen)) store.screen = 'sealed';
    if (error.code !== 'setupCancelled') toast(error.message, 'error');
  }
}

on('limitedEvents', m => { store.limited.events = m.events; });
on('limitedEvent', m => {
  Object.assign(store.limited, { event: m, making: false });
  if (m.kind === 'questDraft') store.quest.drafting = false;
  if (m.new) { store.draft = null; store.screen = 'limitedBuild'; }
});
on('draft', m => {
  store.draft = m;
  store.limited.making = false;
  if (store.screen !== 'match') store.screen = 'draft';
});
on('limitedRun', m => { store.limited.run = m; });
on('started', () => { if (store.after?.screen !== 'limited') store.limited.run = null; });
on('blocks', m => { store.blocks = m.forge; });
