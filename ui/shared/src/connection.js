// The connection to Socket Forge. Features ask for things with `request` or `attempt`, and say with
// `on` what to do with the messages they care about. What the server sends goes into the store.
import { SocketForge, browserKeys, takeAdminKey } from 'socket-forge.js';
import { store, toast } from './store.js';
import { profileOf } from './app/profile.js';

/** What this UI can show of an extension's mode, besides the game. */
export const SUPPORTS = ['notes', 'questions', 'status'];

/** The library's connection, or null before there is one. It can't be in the store: Vue can't wrap it. */
let forge = null;
/** The player's own server while they are on someone else's: only messages come from there, so pictures come from here. */
let own = null;
const handlers = new Map();
/** Counts the connections that were started, so an old one's news is ignored. */
let current = 0;

/** Calls `handler` with every message of a type. Each feature registers its own as it is loaded. */
export function on(type, handler) {
  if (!handlers.has(type)) handlers.set(type, []);
  handlers.get(type).push(handler);
}

/** Hands a message to the features that care about it. */
export function receive(message) { for (const handler of handlers.get(message.type) ?? []) handler(message); }

/** The library's connection: `forge.lobby`, `forge.seat`, `forge.file(...)`. Null while there is none. */
export const connection = () => forge;

/** The server's address: the one this page came from, or `?server=` for a page served by something else, as in development. */
const address = () => new URLSearchParams(location.search).get('server') ?? location.origin;

/**
 * Connects, and goes on trying until there is a server. `options` are the library's: a `password`, or
 * for someone else's server a join `code` and the `socket` that reaches it.
 */
export async function connect(options = {}, url = address()) {
  const mine = ++current;
  forge?.close();
  forge = null;
  Object.assign(store, { connected: false, refused: null, welcome: null });
  const { name, portrait } = profileOf(store.settings.profile);
  const next = new SocketForge(url, {
    app: { name: 'Game Night', version: '1.0.0' }, supports: SUPPORTS,
    ...(name ? { name } : {}), ...(portrait >= 0 ? { portrait } : {}), ...options,
  });
  next.on('message', message => { if (mine === current) { forge = next; receive(message); } });
  next.on('disconnected', () => { if (mine === current) store.connected = false; });
  next.on('closed', why => { if (mine === current && why) refuse(why); });
  while (mine === current) {
    try { await next.open(); return next; }
    catch (error) {
      if (mine !== current) return null;
      if (!['unreachable', 'closed'].includes(error.code)) { refuse(error); return null; }
      if (options.socket) { refuse(error); return null; }
      await new Promise(done => setTimeout(done, 1000));
    }
  }
  return null;
}

/** Opens the player's own server beside someone else's, for its files and decks (`fileUrl`, `ownRequest`). */
export async function openFiles() {
  own = new SocketForge(address(), { app: { name: 'Game Night', version: '1.0.0' } });
  while (!store.ownServer) {
    try { await own.open(); store.ownServer = true; }
    catch { await new Promise(done => setTimeout(done, 2000)); }
  }
}
/** Asks the player's own server, while they are on someone else's. */
export const ownRequest = (type, fields = {}) => own.request(type, fields);

function refuse({ code, message }) { Object.assign(store, { connected: false, refused: { code, message } }); }

/** Connects this page to its own server. The desktop app and the server's console give the admin key in the address. */
export function connectHome(options = {}) {
  const adminKey = takeAdminKey();
  return connect({ ...(adminKey ? { adminKey } : {}), ...options });
}

/** The admin key that this browser keeps for the server it is on, or null. */
export const keptAdminKey = () => (forge ? browserKeys().get(forge.url, 'admin') : null);

/** Asks the server for something, and resolves with its answer. Rejects with a `SocketForgeError` (`code`, `message`). */
export async function request(type, fields) {
  if (!forge) throw Object.assign(new Error('There is no connection to the server.'), { code: 'closed' });
  return forge.request(type, fields ?? {});
}

/** As `request`, for when a refusal only needs to be shown. Resolves with null then. */
export async function attempt(type, fields) {
  try { return await request(type, fields); } catch (error) { toast(error.message, 'error'); return null; }
}

/** The address of a file, such as `/img?key=...`, on the player's own server. Null while there is no connection. */
export function fileUrl(path) {
  if (store.joined) return store.ownServer ? own.file(path) : null;
  return store.welcome && forge ? forge.file(path) : null;
}

on('welcome', m => { Object.assign(store, { welcome: m, player: m.player.id, connected: true, refused: null }); });
// The server lets people in while its Forge is loading, and says later what it has.
on('forgeLoaded', ({ type, ...has }) => { store.welcome = { ...store.welcome, ...has, loading: undefined }; });
// What the server says without being asked, such as a game that Forge refuses only as it begins.
on('error', m => { if (m.ref === undefined) toast(m.message, 'error'); });
