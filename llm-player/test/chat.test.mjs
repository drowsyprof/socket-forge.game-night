import test from 'node:test';
import assert from 'node:assert/strict';
import { newChat, sayText, CHAT_BANTER, CHAT_SHOWN } from '../src/chat.mjs';
import { PERSONAS, resolvePersona } from '@game-night/shared/personas.mjs';
import { wakePrompt, rulesFor, RULES, HIDDEN_ROLE_BRIEFING, HIDDEN_ROLE_GAME_RULES } from '../src/prompt.mjs';

const line = (id, name, text, player = name) => ({ type: 'chat', id, from: { id: player, name }, text, at: id });

test('a decision shows the lines since the LLM last looked, its own marked', () => {
  const lines = [line(1, 'Ann', 'hi'), line(2, 'Claude', 'hello', 'me'), line(3, 'Ann', 'your move')];
  const first = newChat(lines, null, 'me');
  assert.deepEqual(first.lines, [{ from: 'Ann', text: 'hi' }, { from: 'Claude', text: 'hello', you: true }, { from: 'Ann', text: 'your move' }]);
  assert.equal(first.lastId, 3);
  assert.deepEqual(newChat(lines, 3, 'me').lines, [], 'nothing new');
  const many = Array.from({ length: 40 }, (_, i) => line(i + 1, 'A', `l${i}`));
  assert.equal(newChat(many, null, 'me').lines.length, CHAT_SHOWN, 'the latest only');
});

test('what the LLM says is trimmed, and nothing is nothing', () => {
  assert.equal(sayText('  Is that   all\nyou have? '), 'Is that all you have?');
  assert.equal(sayText('   '), null);
  assert.equal(sayText(42), null);
});

test('a player has the personality it was given, or one at random', () => {
  assert.equal(resolvePersona('villain').id, 'villain');
  assert.notEqual(resolvePersona('random', () => 0.99).id, 'quiet', 'random never picks Quiet');
  assert.ok(PERSONAS.some(p => p.id === resolvePersona(undefined, () => 0).id));
  assert.equal(new Set(PERSONAS.map(p => p.id)).size, PERSONAS.length);
  for (const p of PERSONAS) assert.ok(p.name && p.line && p.voice && p.short, p.id);
});

test('the first wake gives the personality, the rules give the chat', () => {
  const persona = resolvePersona('grump');
  const p = wakePrompt({ name: 'Claude', decision: {}, first: true, persona });
  assert.match(p, /Your personality at this table: The Grump/);
  assert.match(RULES, /act\(\{\.\.\., say: "\.\.\."\}\)/);
  assert.match(RULES, /not an assistant/);
  assert.doesNotMatch(wakePrompt({ name: 'Claude', decision: {}, first: false, persona }), /Your personality/, 'only once');
});

test('a role that first appears after the first wake brings the briefing with it', () => {
  const role = { yours: 'outlaw', objective: 'Eliminate the Sheriff.' };
  assert.match(HIDDEN_ROLE_BRIEFING, /social deduction/);
  assert.match(HIDDEN_ROLE_BRIEFING, /accus/i);
  assert.ok(wakePrompt({ name: 'Claude', decision: { role }, first: false, roles: true }).includes(HIDDEN_ROLE_BRIEFING), 'it can come after the first wake');
  assert.ok(!wakePrompt({ name: 'Claude', decision: { role }, first: false }).includes(HIDDEN_ROLE_BRIEFING), 'not again on later wakes');
  assert.ok(!wakePrompt({ name: 'Claude', decision: { draft: 'M20' }, first: true }).includes(HIDDEN_ROLE_BRIEFING), 'never in a draft');
});

test('a hidden-role game has its own rules and its personality\'s social variant, not the banter', () => {
  const rival = PERSONAS.find(p => p.id === 'rival');
  const role = { yours: 'outlaw', objective: 'Eliminate the Sheriff.' };
  assert.equal(rulesFor({ role }), HIDDEN_ROLE_GAME_RULES);
  assert.equal(rulesFor({}), RULES);
  assert.ok(!HIDDEN_ROLE_GAME_RULES.includes(CHAT_BANTER), 'no banter rules in a hidden-role game');
  assert.ok(RULES.includes(CHAT_BANTER) && !RULES.includes(HIDDEN_ROLE_BRIEFING), 'and no deduction rules in an ordinary one');
  const first = wakePrompt({ name: 'Claude', decision: { role }, first: true, persona: rival });
  assert.ok(first.includes(rival.socialVoice) && !first.includes(rival.voice));
  assert.equal(first.split(HIDDEN_ROLE_BRIEFING).length, 2, 'the briefing once');
  const plain = wakePrompt({ name: 'Claude', decision: {}, first: true, persona: rival });
  assert.ok(plain.includes(rival.voice) && !plain.includes(rival.socialVoice));
  assert.ok(PERSONAS.every(p => p.socialVoice && p.socialShort), 'every personality has a hidden-role variant');
});
