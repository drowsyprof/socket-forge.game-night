// Quest mode: what the server says of the quest, and what the player does in it. Forge runs the
// quest, and quest.js has what the screens work out for themselves.
import { store, toast } from '../store.js';
import { attempt, on, request } from '../connection.js';
import { playGame } from '../game/match.js';

const QUEST = { screen: 'quest', label: 'Back to the quest' };

/** Opens Quest mode: the current quest, or the list of quests when none is loaded. */
export async function openQuest() {
  store.quest.illegal = null;
  store.screen = store.quest.hub?.active ? 'quest' : 'questStart';
  attempt('quests');
  await attempt('quest');
  if (store.screen === 'questStart' && store.quest.hub?.active) store.screen = 'quest';
}

/** Makes a quest ({ create: the fields of quest.js newQuest }) or loads one ({ load: its name }), and opens it. */
export async function startQuest({ create, load }) {
  try {
    await (create ? request('questNew', create) : request('questLoad', { name: load }));
    store.screen = 'quest';
  } catch (error) { toast(error.message, 'error'); }
}

const MESSAGES = {
  duel: play => ['questPlay', { kind: 'duel', i: play.i, title: play.title }],
  challenge: play => ['questPlay', { kind: 'challenge', id: play.id }],
  draftNext: () => ['questDraftNext', {}],
};

/**
 * Plays a duel ({ kind: 'duel', i, title }), a challenge ({ kind: 'challenge', id }) or the next match
 * of the quest's draft ({ kind: 'draftNext' }). When Forge refuses the deck, the quest shows what is
 * wrong and offers to play it all the same (`allowIllegal`).
 */
export async function playQuest(play) {
  store.quest.illegal = null;
  const [type, fields] = MESSAGES[play.kind](play);
  try { await playGame(type, { ...fields, ...(play.allowIllegal ? { allowIllegal: true } : {}) }, QUEST); } catch (error) {
    store.screen = 'quest';
    if (error.code === 'illegalDeck') store.quest.illegal = { message: error.message, msg: play };
    else toast(error.message, 'error');
  }
}

/** Goes on after a quest's game: the match's next game, or back to the quest. */
export async function continueQuest() {
  const over = store.gameOver?.match?.over !== false;
  if (over) { attempt('questContinue'); leaveQuestGame(); } else playGame('questContinue', {}, QUEST).catch(error => toast(error.message, 'error'));
}

/** Gives up what is left of the match. */
export function quitQuestMatch() { attempt('questQuit'); leaveQuestGame(); }

function leaveQuestGame() {
  store.quest.result = null;
  store.gameOver = null;
  store.screen = 'quest';
  attempt('quest');
}

/** Joins a draft tournament of the quest's world. Forge takes the fee, and the packs come as in any draft. */
export async function joinQuestDraft(i) {
  Object.assign(store.quest, { drafting: true, tab: 'drafts' });
  store.draft = null;
  store.limited.side = {};
  store.screen = 'dealing';
  try { await request('questDraftJoin', { i }); } catch (error) {
    leaveQuestDraft();
    if (error.code !== 'setupCancelled') toast(error.message, 'error');
  }
}

/** Shows the quest again when its draft was called off. */
export function leaveQuestDraft() {
  store.quest.drafting = false;
  store.draft = null;
  store.screen = 'quest';
}

on('quests', m => { store.quest.list = m; });
on('questOptions', m => { store.quest.options = m; });
on('quest', m => { store.quest.hub = m; });
on('questDeck', m => { store.quest.deck = m; });
on('questShop', m => { store.quest.shop = m; });
on('questBazaar', m => { store.quest.bazaar = m; });
on('questDrafts', m => { store.quest.drafts = m; });
on('questResult', m => { store.quest.result = m; });
on('questCards', m => { store.quest.shown.push(m); });
