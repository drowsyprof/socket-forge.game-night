import test from 'node:test';
import assert from 'node:assert/strict';
import { joinAsPlayer } from '../src/player.mjs';
import { CODE, fakeServer, othersTurn, priority, state, until } from './fakeServer.mjs';

async function joined(t, options = {}) {
  const server = await fakeServer();
  const log = [];
  const player = await joinAsPlayer({ url: server.url, code: CODE, name: 'Claude', persona: 'villain', log: l => log.push(l), ...options });
  t.after(async () => { await player.leave(); server.close(); });
  return { server, player, log };
}

/** In game g1, with priority and card 12 to play. */
async function playing(t) {
  const x = await joined(t);
  x.server.start('g1');
  x.server.send(priority(1, 4));
  x.server.send(state('g1', 1, [12]));
  return { ...x, first: await x.player.waitForDecision(2000) };
}

test('it says it is an LLM, joins by the code, takes a random deck and is ready', async t => {
  const { server } = await joined(t);
  await until(() => server.me.ready);
  const [hello] = server.sent('hello');
  assert.deepEqual([hello.llm, hello.name, hello.code], [true, 'Claude', undefined]);
  assert.deepEqual(server.sent('joinLobby', 'chooseDeck', 'ready'), [{ type: 'joinLobby', code: CODE }, { type: 'chooseDeck', deck: 'random' }, { type: 'ready', ready: true }]);
  // The leader changes what is played: everyone is asked again.
  server.me.ready = false;
  server.change({ setup: { ...server.lobby.setup, mode: 'commander' } });
  await until(() => server.me.ready);
  assert.equal(server.sent('chooseDeck').length, 1, 'it keeps its deck');
});

test('a code of no lobby fails with the server\'s reason', async t => {
  const server = await fakeServer();
  t.after(server.close);
  await assert.rejects(joinAsPlayer({ url: server.url, code: 'NOPE' }), /no such lobby/);
});

test('a priority with nothing to play passes without the LLM', async t => {
  const { server, player } = await joined(t);
  server.start('g1');
  server.send(priority(1, 4));
  server.send(state('g1', 1));
  assert.deepEqual(await player.waitForDecision(500), { status: 'waiting' });
  assert.deepEqual(server.sent('act'), [{ type: 'act', action: 'ok', decision: 4 }]);
});

test('the LLM\'s moves are checked and sent, and it gets what comes next', async t => {
  const { server, player, first } = await playing(t);
  assert.equal(first.status, 'your_decision');
  assert.deepEqual(first.decision.actionable, [12]);
  assert.match(first.decision.you.personality, /Villain/);
  assert.match((await player.act({ action: 'answer', value: [0] })).error, /no open question/);
  assert.match((await player.act({ action: 'cancel' })).error, /cancel button/);
  assert.match((await player.act({ action: 'card' })).error, /Give the id/);
  assert.equal(server.sent('act').length, 0, 'refused moves are not sent');

  let acting = player.act({ action: 'card', id: 12, say: 'All part of the plan.' });
  await until(() => server.sent('act').length);
  server.send({ type: 'prompt', input: 'InputSelectTargets', seq: 2, decision: 5, ok: 'OK', okEnabled: false, cancelEnabled: true });
  server.send(state('g1', 2));
  const next = await acting;
  assert.equal(next.decision.prompt.input, 'InputSelectTargets');
  assert.deepEqual(server.sent('chat', 'act'), [{ type: 'chat', text: 'All part of the plan.' }, { type: 'act', action: 'card', id: 12 }]);

  acting = player.act({ action: 'cancel' });
  await until(() => server.sent('act').length === 2);
  server.send(othersTurn(3, 6));
  server.send(state('g1', 3));
  assert.deepEqual(await acting, { status: 'done' });
  assert.match((await player.act({ action: 'ok' })).error, /nothing to decide/);
});

test('a move the server refuses comes back with its reason', async t => {
  const { server, player } = await playing(t);
  server.answers.act = (m, send) => send({ type: 'error', code: 'badMessage', message: 'No such card.', ref: m.ref });
  assert.deepEqual(await player.act({ action: 'card', id: 99 }), { error: 'No such card.' });
});

test('a question comes before the prompt, and the smallest move is Forge\'s own answer', async t => {
  const { server, player } = await playing(t);
  server.send({ type: 'ask', game: 'g1', id: 7, kind: 'choose', min: 1, max: 1, options: [{ i: 0, label: 'A' }, { i: 1, label: 'B' }] });
  await until(() => player.key() === 'ask:7');
  assert.match((await player.act({ action: 'ok' })).error, /open question/);
  assert.deepEqual(player.fallBack(), { type: 'answer', id: 7, value: 'default' });
});

test('it hears the end of each game once, and plays the lobby\'s next one', async t => {
  const { server, player, log } = await playing(t);
  server.send({ type: 'gameOver', game: 'g1', winner: 'Ann', won: false, draw: false });
  await until(() => player.activity() === 'lobby');
  assert.deepEqual(await player.waitForDecision(2000), { status: 'game_over', result: { winner: 'Ann', won: false, draw: false } });
  assert.ok(log.some(l => /lost \(winner: Ann\)/.test(l)));
  server.me.ready = false;
  server.change({ state: 'between' });
  server.send({ type: 'ask', id: -1, kind: 'sideboard', cards: [], setup: true });
  await until(() => server.me.ready);
  await until(() => server.sent('answer').length);
  assert.deepEqual(server.sent('answer'), [{ type: 'answer', id: -1, value: 'default' }], 'the deck stays as it is');
  assert.deepEqual(await player.waitForDecision(300), { status: 'waiting' });

  server.start('g2');
  assert.deepEqual(await player.act({ action: 'ok' }), { status: 'done' }, 'a move for the last game is not made in this one');
  server.send(priority(1, 4));
  server.send(state('g2', 1, [30]));
  const next = await player.waitForDecision(2000);
  assert.deepEqual(next.decision.actionable, [30]);
  assert.equal(player.activity(), 'game:g2');
});

test('the chat since the last decision comes with the next one', async t => {
  const { server, player } = await joined(t);
  server.start('g1');
  server.send({ type: 'chat', lobby: 'L1', id: 1, from: { id: 'p1', name: 'Ann' }, text: 'You will lose.', at: 1 });
  server.send({ type: 'chat', lobby: 'L1', id: 2, from: { id: 'p2', name: 'Claude' }, text: 'Never.', at: 2 });
  server.send(priority(1, 4));
  server.send(state('g1', 1, [12]));
  const r = await player.waitForDecision(2000);
  assert.deepEqual(r.decision.chat, [{ from: 'Ann', text: 'You will lose.' }, { from: 'Claude', text: 'Never.', you: true }]);
  assert.equal(player.decision().chat, undefined, 'once');
  assert.ok((await player.say(' ')).error);
});

test('it plays on in a seat that someone hands over during a game', async t => {
  const { server, player } = await playing(t);
  server.send({ type: 'seated', table: null, seat: null });
  await until(() => !player.deciding());
  // Another game, which began before the last one: there is no `started` for it.
  server.send({ type: 'seated', table: 3, seat: 0 });
  server.send(state('g0', 1, [12]));
  server.send(priority(1, 9));
  const r = await player.waitForDecision(2000);
  assert.equal(r.status, 'your_decision');
  assert.equal(player.activity(), 'game:g0');
});

test("in a saved tournament it keeps the deck of its place", async t => {
  const { server } = await joined(t);
  await until(() => server.me.ready);
  server.me.ready = false;
  delete server.me.deck;
  server.change({ resumes: true });
  await until(() => server.me.ready);
  assert.equal(server.sent('chooseDeck').length, 1, 'only the one before');
});

test('it drafts, and answers what an extension\'s mode asks', async t => {
  const { server, player } = await joined(t);
  server.change({ state: 'playing', setup: { ...server.lobby.setup, kind: 'draft' } });
  const pack = { type: 'draftPack', lobby: 'L1', product: 'M20', round: 1, rounds: 3, pick: 1, pass: 'left', pack: [{ name: 'Shock', cost: '{R}' }, { name: 'Bog Wraith' }], picked: { Sideboard: [] } };
  server.send(pack);
  const r = await player.waitForDecision(2000);
  assert.deepEqual(r.decision.pack.map(c => [c.i, c.name]), [[0, 'Shock'], [1, 'Bog Wraith']]);
  const acting = player.act({ action: 'pick', id: 1 });
  await until(() => server.sent('pickCard').length);
  assert.deepEqual(server.sent('pickCard'), [{ type: 'pickCard', round: 1, pick: 1, index: 1 }]);
  server.send({ ...pack, pick: 2, pack: [] });
  assert.deepEqual(await acting, { status: 'done' });

  server.change({ state: 'setup' });
  server.send({ type: 'modeNotes', lobby: 'L1', notes: [], questions: [{ id: 'pile', title: 'Which pile?', choices: [{ id: 'a', label: 'Pile 1' }, { id: 'b', label: 'Pile 2' }], min: 1, max: 1 }] });
  const asked = await player.waitForDecision(2000);
  assert.deepEqual(asked.decision.question.options, [{ i: 0, label: 'Pile 1' }, { i: 1, label: 'Pile 2' }]);
  assert.match((await player.act({ action: 'answer', value: [0, 1] })).error, /Choose 1/);
  assert.deepEqual(player.fallBack(), { type: 'answerMode', question: 'pile', choices: ['a'] });
});

test('its part is over when it is removed from the lobby', async t => {
  const { server, player } = await playing(t);
  server.send({ type: 'leftLobby', lobby: 'L1', reason: 'removed' });
  await until(() => player.ended);
  assert.deepEqual(await player.waitForDecision(2000), { status: 'lobby_over', why: 'Removed from the lobby.' });
});
