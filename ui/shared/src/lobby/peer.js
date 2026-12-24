// Peer to peer: playing with people on other servers, with no port to open (the library's `/peer`).
// The admin's page carries the guests to its server. A guest's page is on two servers: the host's,
// where it plays, and its own, which has the pictures and the guest's own decks.
import { store, toast } from '../store.js';
import { attempt, connect, connection, on, openFiles } from '../connection.js';
import { desktop } from '../app/desktop.js';
import { joinLobby } from './lobbies.js';

// ---------- Codes ----------

const plain = code => code.toUpperCase().replace(/[^A-Z0-9]/g, '');

/**
 * What someone typed in Join a game: a lobby's code, a server's join code, or an invitation, which is
 * both. A join code is longer than a lobby's: four groups of four.
 */
export function readCode(text) {
  const [first, second] = text.split('/').map(s => s.trim()).filter(Boolean);
  if (!first) return {};
  return plain(first).length > 8 ? { server: first, ...(second ? { lobby: second } : {}) } : { lobby: first };
}
/** One code for a lobby on a server that people reach by its join code. */
export const invitation = (server, lobby) => `${server}/${lobby}`;

// ---------- Going to someone's server ----------

// Which server this tab is on outlives a reload. Going there or back is a reload, so nothing of the
// other server is left on the screens.
const PLACE = 'gn-elsewhere';
const place = () => { try { return JSON.parse(sessionStorage.getItem(PLACE)); } catch { return null; } };

export async function goTo({ server, lobby }) {
  if (store.lobby) await attempt('leaveLobby');
  sessionStorage.setItem(PLACE, JSON.stringify({ server, lobby }));
  location.reload();
}
export async function goHome() {
  if (store.lobby) await attempt('leaveLobby');
  sessionStorage.removeItem(PLACE);
  location.reload();
}

/** Connects to the server this tab went to. Resolves false when that is the player's own. */
export async function connectElsewhere() {
  const there = place();
  if (!there) return false;
  store.joined = { code: there.server };
  openFiles();
  const { throughCode } = await import('socket-forge.js/peer');
  const { url, options } = throughCode(there.server);
  connect(options, url).then(forge => {
    // The lobby's code is for the first visit. After a reload, the player's seat is there already.
    if (!forge || !there.lobby) return;
    sessionStorage.setItem(PLACE, JSON.stringify({ server: there.server }));
    joinLobby({ code: there.lobby });
  });
  return true;
}

// ---------- Letting people in ----------

/** The library's PeerHost while this page carries guests. It can't be in the store: Vue can't wrap it. */
let host = null;

function show() {
  store.hosting = host && host.state !== 'off' ? { code: host.code, state: host.state, problem: host.problem, guests: host.guests } : null;
}

export async function startHosting() {
  if (host && host.state !== 'off') return;
  const { hostPeers } = await import('socket-forge.js/peer');
  try {
    host = await hostPeers(connection());
    host.on('changed', show);
    show();
  } catch (error) { toast(error.message, 'error'); }
}
export async function stopHosting() {
  try { await host?.turnOff(); } catch (error) { toast(error.message, 'error'); }
  host = null;
  show();
}
/** Replaces the join code: whoever has only the old one can't come in any more. */
export const newJoinCode = () => host?.newCode().catch(error => toast(error.message, 'error'));

// After a reload, the page goes on carrying guests.
on('welcome', m => { if (m.admin && m.peer && !store.joined) startHosting(); });

// Closing the page ends every guest's connection, so the browser asks first. The desktop app keeps its window.
if (!desktop) globalThis.addEventListener?.('beforeunload', event => { if (host?.guests) event.preventDefault(); });
