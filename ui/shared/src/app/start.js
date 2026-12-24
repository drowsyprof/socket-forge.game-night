// What every one of our UIs does as its page opens: connects, and starts what runs beside the screens.
import { store } from '../store.js';
import { connectHome, on, request, attempt } from '../connection.js';
import { joinLobby } from '../lobby/lobbies.js';
import { connectElsewhere } from '../lobby/peer.js';
import { answer } from '../game/match.js';
import { startAutopass, autopass } from '../game/priority.js';
import { reportInGame } from './desktop.js';
import { startMusic, musicState } from './music.js';
import { sfx } from './sound.js';

/** `watch` is Vue's. */
export function startApp(watch) {
  startAutopass();
  reportInGame(store, watch);
  startMusic(watch);
  followInvite();
  connectElsewhere().then(gone => { if (!gone) connectHome(); });
  // For scripted testing, in development only.
  if (import.meta.env.DEV) window.__gn = { store, request, attempt, answer, autopass, sfx, musicState };
}

/** An invite link has its lobby's code (`?lobby=...`): the page joins it once it is connected, and forgets the code. */
function followInvite() {
  const url = new URL(location.href);
  let code = url.searchParams.get('lobby');
  if (!code) return;
  url.searchParams.delete('lobby');
  history.replaceState(null, '', url);
  on('welcome', () => { if (code) { joinLobby({ code }); code = null; } });
}
