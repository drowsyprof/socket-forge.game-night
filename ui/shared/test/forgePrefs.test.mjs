import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaultRules, rulesLine, FORGE_RULES, promptsFrom, DEFAULT_PROMPTS, warnsManaLost, seconds } from '../src/app/forgePrefs.js';

test('a short line for the rules', () => {
  assert.equal(rulesLine(FORGE_RULES), 'London mulligan · undo free · AI thinks up to 5 s');
  assert.equal(rulesLine({ mulligan: 'Houston', undo: 'Off', filteredHands: true, aiSideboarding: 'Human For AI', aiCheats: true, aiTimeout: 120 }),
    'Houston mulligan · no undo · filtered hands · you sideboard for the AI · AI cheats · AI thinks up to 2 min');
  assert.equal(seconds(600), '10 min');
});

test("each person's prompts: saved over the defaults, anything else dropped", () => {
  assert.deepEqual(promptsFrom(undefined), DEFAULT_PROMPTS);
  const p = promptsFrom({ interrupts: { attackers: false, nonsense: true, targeting: 'yes' }, graveyardOrder: 'sometimes' });
  assert.equal(p.interrupts.attackers, false);
  assert.equal(p.interrupts.opponentSpell, true);
  assert.equal(p.interrupts.targeting, false, 'not a boolean: the default');
  assert.equal('nonsense' in p.interrupts, false);
  assert.equal(p.graveyardOrder, 'relevant');
  assert.deepEqual(promptsFrom({ graveyardOrder: 'always' }), { ...DEFAULT_PROMPTS, graveyardOrder: 'always' });
});

test('the lost-mana warning: only on a priority prompt the server says would lose mana, unless turned off', () => {
  const prompt = { input: 'InputPassPriority', okEnabled: true };
  assert.equal(warnsManaLost(prompt, { manaLost: true }, {}), true, 'on by default');
  assert.equal(warnsManaLost(prompt, { manaLost: true }, { manaWarning: false }), false);
  assert.equal(warnsManaLost(prompt, {}, {}), false);
  assert.equal(warnsManaLost({ input: 'InputAttack', okEnabled: true }, { manaLost: true }, {}), false);
  assert.equal(warnsManaLost({ ...prompt, okEnabled: false }, { manaLost: true }, {}), false);
});

