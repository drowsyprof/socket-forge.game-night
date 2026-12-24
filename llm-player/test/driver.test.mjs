import test from 'node:test';
import assert from 'node:assert/strict';
import { play } from '../src/driver.mjs';
import { joinAsPlayer } from '../src/player.mjs';
import { joinLobby, playCommand } from '../src/index.mjs';
import { CODE, fakeServer, othersTurn, priority, state, until } from './fakeServer.mjs';

test('the LLM is woken for its decisions, with a conversation for each game, and plays through the bridge', async t => {
  const server = await fakeServer();
  t.after(server.close);
  const player = await joinAsPlayer({ url: server.url, code: CODE, name: 'Claude' });
  const wakes = [];
  const driver = { start: ({ bridge }) => ({ async wake(turn) {
    wakes.push(turn);
    const act = (token, args) => fetch(bridge.url, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify({ name: 'act', args }) });
    if (wakes.length === 1) assert.equal((await act('wrong', { action: 'ok' })).status, 403);
    assert.equal((await (await act(bridge.token, { action: 'ok' })).json()).status, 'done');
    return { sessionId: `s${wakes.length}` };
  } }) };
  const playingOn = play({ player, driver });
  for (const [game, seq] of [['g1', 1], ['g1', 3], ['g2', 1]]) {
    if (seq === 1) server.start(game);
    const before = server.sent('act').length;
    server.send(priority(seq, seq));
    server.send(state(game, seq, [12]));
    await until(() => server.sent('act').length > before);
    server.send(othersTurn(seq + 1, seq + 1));
    server.send(state(game, seq + 1));
    await new Promise(r => setTimeout(r, 1500));
    if (seq === 3) { server.send({ type: 'gameOver', game, winner: 'Ann' }); await new Promise(r => setTimeout(r, 300)); }
  }
  server.send({ type: 'leftLobby', lobby: 'L1', reason: 'closed' });
  await playingOn;
  assert.deepEqual(wakes.map(w => w.sessionId), [undefined, 's1', undefined]);
  assert.match(wakes[0].prompt, /Your name at the table: Claude/);
  assert.doesNotMatch(wakes[1].prompt, /Your name/);
  await player.leave();
});

test('an LLM that leaves a decision open is asked again twice, and then the smallest move is made', async t => {
  const server = await fakeServer();
  t.after(server.close);
  const player = await joinAsPlayer({ url: server.url, code: CODE });
  const stopping = new AbortController();
  const prompts = [];
  const playingOn = play({ player, driver: { start: () => ({ async wake({ prompt }) { prompts.push(prompt); return { sessionId: 's' }; } }) }, signal: stopping.signal });
  server.answers.act = (m, send) => { send({ type: 'done', ref: m.ref }); server.send(othersTurn(2, 2)); server.send(state('g1', 2)); };
  server.start('g1');
  server.send(priority(1, 1));
  server.send(state('g1', 1, [12]));
  await until(() => server.sent('act').length);
  assert.equal(prompts.length, 3);
  assert.match(prompts[2], /attempt 3/);
  assert.deepEqual(server.sent('act'), [{ type: 'act', action: 'ok', decision: 1 }]);
  stopping.abort();
  await playingOn;
  await player.leave();
});

test('the desktop app\'s player is a process of its own, which leaves when it is stopped', async t => {
  const server = await fakeServer();
  t.after(server.close);
  const lines = [];
  const ended = [];
  const running = joinLobby({ url: server.url, code: CODE, driver: 'ollama', persona: 'stoic', log: l => lines.push(l), onEnd: e => ended.push(e) });
  await until(() => server.me.ready);
  await until(() => lines.some(l => /The Stoic/.test(l)));
  running.stop();
  await until(() => ended.length);
  assert.equal(server.sent('leaveLobby').length, 1);
  assert.deepEqual(ended, [{ error: null }]);
});

test('a player that can\'t join says why', async t => {
  const server = await fakeServer();
  t.after(server.close);
  const { error } = await new Promise(onEnd => joinLobby({ url: server.url, code: 'NOPE', driver: 'ollama', onEnd }));
  assert.match(error, /no such lobby/);
});

test('secrets are not on the command line', () => {
  const { args, env } = playCommand({ url: 'http://x', key: 'k-secret', password: 'p-secret', code: 'C', driver: 'claude', model: 'opus' });
  assert.ok(!args.join(' ').includes('secret'));
  assert.deepEqual([env.LLM_PLAYER_KEY, env.LLM_PLAYER_PASSWORD], ['k-secret', 'p-secret']);
});
