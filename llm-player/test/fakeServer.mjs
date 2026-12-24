// A server that answers as Socket Forge does, for the tests. It has one lobby, whose invite code is CODE,
// and answers `done` to whatever `on` says nothing about. It keeps what the player sent in `got`.
import { WebSocketServer } from 'ws';

export const CODE = 'K7QM-2XHD';

export async function fakeServer() {
  const wss = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  await new Promise(r => wss.on('listening', r));
  const me = { id: 'p2', name: 'Claude', here: true, ready: false, bot: true, llm: true };
  const lobby = {
    type: 'lobby', id: 'L1', name: 'Friday', open: false, code: CODE, leader: 'p1', state: 'setup', allow: { bots: true, llms: true },
    setup: { kind: 'game', mode: 'constructed', games: 1, rules: {} },
    players: [{ id: 'p1', name: 'Ann', here: true, ready: false }, me],
    seats: [{ seat: 0, for: 'player', player: 'p1' }, { seat: 1, for: 'player', player: 'p2' }],
  };
  const server = {
    url: `http://127.0.0.1:${wss.address().port}`,
    got: [], lobby, me,
    answers: {
      hello(m, send) {
        me.name = m.name;
        send({ type: 'welcome', protocol: 1, forge: '2.0', player: { id: 'p2', name: m.name }, playerKey: 'key', admin: false, modes: [], ref: m.ref });
        send({ type: 'seated', table: null, seat: null });
        send({ type: 'lobbies', lobbies: [] });
      },
      joinLobby(m, send) {
        if (m.code !== CODE) { send({ type: 'error', code: 'noLobby', message: 'There is no such lobby.', ref: m.ref }); return; }
        send(lobby);
        send({ type: 'done', ref: m.ref });
      },
      chooseDeck(m, send) { me.deck = { name: 'Random' }; send({ type: 'done', ref: m.ref }); send(lobby); },
      ready(m, send) { me.ready = m.ready; send({ type: 'done', ref: m.ref }); send(lobby); },
      leaveLobby(m, send) { send({ type: 'leftLobby', lobby: 'L1', reason: 'left' }); send({ type: 'lobbies', lobbies: [] }); send({ type: 'done', ref: m.ref }); },
    },
    send: m => wss.clients.forEach(c => c.send(JSON.stringify(m))),
    /** Changes the lobby and tells the player. */
    change: more => { Object.assign(lobby, more); server.send(lobby); },
    /** Starts a game with the player on seat 1. */
    start(game) {
      server.change({ state: 'playing', game });
      server.send({ type: 'seated', table: 0, seat: 1 });
      server.send({ type: 'started', game });
    },
    /** What the player sent of these types, without the rest of the envelope. */
    sent: (...types) => server.got.filter(m => types.includes(m.type)).map(({ ref: _, ...m }) => m),
    close: () => { wss.clients.forEach(c => c.terminate()); wss.close(); },
  };
  wss.on('connection', ws => ws.on('message', data => {
    const m = JSON.parse(data);
    server.got.push(m);
    const send = x => ws.send(JSON.stringify(x));
    (server.answers[m.type] ?? (() => send({ type: 'done', ref: m.ref })))(m, send);
  }));
  return server;
}

/** The state after prompt `seq`, with what the player can play. */
export const state = (game, seq, actionable = [], more = {}) => ({
  type: 'state', game, me: 1, promptSeq: seq, paying: {},
  board: { turn: 2, phase: 'MAIN1', activePlayer: 1, players: [{ id: 0, name: 'Ann', life: 20, zones: {}, counts: {} }, { id: 1, name: 'Claude', life: 20, zones: {}, counts: {} }], stack: [], selection: { targets: [], chosen: [], actionable }, ...more },
});
/** A prompt with priority. */
export const priority = (seq, decision) => ({ type: 'prompt', input: 'InputPassPriority', seq, decision, ok: 'OK', okEnabled: true, cancelEnabled: false });
/** The prompt while someone else decides. */
export const othersTurn = (seq, decision) => ({ type: 'prompt', input: null, seq, decision, okEnabled: false, cancelEnabled: false });

/** Waits until `check` gives something truthy, and returns it. */
export async function until(check) {
  for (const limit = Date.now() + 5000; Date.now() < limit;) {
    const x = check();
    if (x) return x;
    await new Promise(r => setTimeout(r, 10));
  }
  throw new Error(`Never came: ${check}`);
}
