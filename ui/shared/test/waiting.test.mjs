import test from 'node:test';
import assert from 'node:assert/strict';
import { deciding, doing, elapsed, timeLeft, waitingLine, portraitTags } from '../src/game/waiting.js';

const game = (...players) => ({ phase: 'COMBAT_DECLARE_BLOCKERS', players });
const you = { id: 1, name: 'You', waiting: { for: 'priority', ms: 0 } };

test('says what another player is deciding, not what the prompt says', () => {
  assert.equal(doing('block'), 'choosing blockers');
  assert.equal(doing('priority', 'MAIN1'), 'thinking in Main 1');
  assert.equal(doing('somethingNew'), 'deciding', 'a code this client doesn\'t know yet');
});

test('the line names the one player deciding, with the time once it\'s long', () => {
  const g = game(you, { id: 2, name: 'Claude', waiting: { for: 'block', ms: 1200 } }, { id: 3, name: 'Forge', priority: true });
  assert.equal(waitingLine(g, 1), 'Claude is choosing blockers', 'my own decision and Forge\'s AI aren\'t listed');
  assert.equal(waitingLine(g, 1, 11000), 'Claude is choosing blockers · 12s', 'the time keeps counting after the state arrived');
  assert.equal(waitingLine(game(you), 1), null);
});

test('several players deciding at once are all listed; players who lost are not', () => {
  const g = game(you, { id: 2, name: 'Claude', waiting: { for: 'mulligan', ms: 65000 } }, { id: 3, name: 'Codex', waiting: { for: 'mulligan', ms: 0 } },
    { id: 4, name: 'Ollama', lost: true, waiting: { for: 'priority', ms: 0 } });
  assert.deepEqual(deciding(g, 1).map(d => d.name), ['Claude', 'Codex']);
  assert.equal(waitingLine(g, 1), 'Waiting for Claude (deciding on a mulligan, 1m 05s), Codex (deciding on a mulligan)');
  assert.equal(elapsed(2999), '');
});

test('with a time limit the line counts down what is left instead', () => {
  const g = game(you, { id: 2, name: 'Claude', waiting: { for: 'block', ms: 1000, left: 119000 } });
  assert.equal(waitingLine(g, 1), 'Claude is choosing blockers · 1:59 left');
  assert.equal(waitingLine(g, 1, 100500), 'Claude is choosing blockers · 19s left');
  assert.equal(timeLeft(5000, 9000), '0s left', 'never below zero');
  assert.equal(timeLeft(null), '');
});

test('portrait tags: whose turn, and who the game waits on', () => {
  const ana = { id: 1, name: 'Ana' }, bo = { id: 2, name: 'Bo' };
  const g = (extra = {}) => ({ turn: 5, phase: 'MAIN1', activePlayer: 2, players: [ana, bo], ...extra });
  // Bo's turn, Bo thinking with priority (Forge's AI has no waiting entry).
  assert.deepEqual(portraitTags(g(), { ...bo, priority: true }, 1), { turn: "Bo's turn", step: 'Main 1', wait: 'Thinking' });
  assert.deepEqual(portraitTags(g(), ana, 1), { turn: null, step: null, wait: null });
  // Bo attacks; Ana is asked for blockers.
  assert.equal(portraitTags(g(), { ...ana, waiting: { for: 'block', ms: 0 } }, 1).wait, 'Your move');
  assert.equal(portraitTags(g({ activePlayer: 1 }), { ...bo, waiting: { for: 'block', ms: 0 } }, 1).wait, 'Choosing blockers');
  assert.equal(portraitTags(g({ activePlayer: 1 }), { ...ana, priority: true }, 1).turn, 'Your turn');
  // A teammate's turn under shared team turns.
  assert.equal(portraitTags(g({ activeTeam: [1, 2] }), bo, 1).turn, "Your team's turn");
  // A player who has lost gets no tags, though Forge may leave priority on them.
  assert.deepEqual(portraitTags(g(), { ...bo, lost: true, priority: true }, 1), { turn: null, step: null, wait: null });
});
