import test from 'node:test';
import assert from 'node:assert/strict';
import { adviceKey, adviceFacts, GUIDE, MAX_FACTS } from '../src/annotations/annotate.js';

const bears = { id: 41, name: 'Grizzly Bears', controller: 1, zone: 'Battlefield', type: 'Creature - Bear', power: 2, toughness: 2, tapped: true };
const aura = { id: 42, name: 'Rancor', controller: 1, zone: 'Battlefield', type: 'Enchantment - Aura', attachedTo: 41, text: 'Enchanted creature gets +2/+0 and has trample.' };
const game = () => ({
  turn: 5, phase: 'COMBAT_DECLARE_BLOCKERS', activePlayer: 2, stack: [], log: ['Turn 5 (Dad)', 'Dad attacks.'],
  combat: { attackers: [{ card: 57, defender: 'player:1', blockers: [41] }] },
  selection: { targets: ['card:41', 'card:57'], chosen: ['card:41'], actionable: [5] },
  players: [
    { id: 1, name: 'You', life: 18, counts: { Hand: 2, Library: 40 }, zones: { Battlefield: [bears, aura], Hand: [{ id: 5, name: 'Giant Growth', type: 'Instant', text: 'Target creature gets +3/+3.' }], Graveyard: [{ id: 9, name: 'Shock' }] } },
    { id: 2, name: 'Dad', life: 20, counts: { Hand: 3, Library: 38 }, zones: { Battlefield: [{ id: 57, name: 'Goblin Piker', controller: 2, zone: 'Battlefield', power: 2, toughness: 1 }], Hand: [{ id: 6, hidden: true }, { id: 7, hidden: true }] } },
  ],
});
const seat = (prompt, g = game(), asks = []) => ({ prompt: { seq: 1, decision: 9, ...prompt }, state: { promptSeq: 1, me: 1, board: g }, asks });

test('advises at the decisions an LLM seat would be woken for, and at paying', () => {
  assert.equal(adviceKey(seat({ input: 'InputBlock', okEnabled: true })), 'prompt:9');
  assert.equal(adviceKey(seat({ input: 'InputPayMana', okEnabled: true })), 'prompt:9', 'a seat auto-pays; a person presses Auto');
  const g = game(); g.selection.actionable = [];
  assert.equal(adviceKey(seat({ input: 'InputPassPriority', okEnabled: true }, g)), null, 'nothing to play but pass');
  assert.equal(adviceKey(seat({ input: 'InputPassPriority', okEnabled: true })), 'prompt:9', 'an instant could be cast');
  const waiting = game(); waiting.selection = { targets: [], chosen: [], actionable: [] };
  assert.equal(adviceKey(seat({ input: null }, waiting)), null, 'another player decides');
  assert.equal(adviceKey({ ...seat({ input: 'InputBlock', okEnabled: true }), state: { promptSeq: 0, board: game() } }), null, 'the board is behind the prompt');
  assert.equal(adviceKey(seat({ input: 'InputPassPriority', okEnabled: true }, game(), [{ id: 3, kind: 'choose', options: [{}, {}] }])), 'ask:3');
  assert.equal(adviceKey(seat({}, game(), [{ id: 4, kind: 'reveal', options: [{}] }])), null, 'only something to look at');
  assert.equal(adviceKey(seat({}, game(), [{ id: 5, kind: 'confirm', options: [{}], min: 1 }])), null, 'one option that must be taken');
});

test('the facts carry the board, the decision, the buttons on screen and what can be clicked, by name', () => {
  const buttons = { main: { label: '1 Blocker', sub: 'To Damage' }, second: null, allAttack: false, resolveAll: false };
  const f = adviceFacts({ game: game(), me: 1, prompt: { input: 'InputBlock', message: 'Declare blockers', okEnabled: true }, buttons });
  assert.equal(f.you, 'You');
  assert.equal(f.whoseTurn, 'Dad');
  assert.deepEqual(f.combat, [{ attacker: 'Goblin Piker', attacking: 'you (your portrait)', blockedBy: ['Grizzly Bears'] }]);
  assert.equal(f.players[0].battlefield[1].attachedTo, 'Grizzly Bears');
  assert.deepEqual(f.players[0].hand.map(c => c.name), ['Giant Growth']);
  assert.equal(f.decision.buttons.main, '1 Blocker (To Damage)');
  assert.deepEqual(f.decision.glowing, ['Giant Growth']);
  assert.deepEqual(f.decision.canClick, ['Grizzly Bears', 'Goblin Piker']);
  assert.deepEqual(f.decision.chosen, ['Grizzly Bears']);
  assert.equal(f.decision.banner, 'Declare blockers');
  const greyed = adviceFacts({ game: game(), me: 1, prompt: { input: 'InputPayMana', okEnabled: false }, buttons: { main: { label: 'Auto', sub: '' }, second: 'Cancel' } });
  assert.equal(greyed.decision.buttons.main, 'Auto (greyed out)');
  assert.equal(greyed.decision.buttons.second, 'Cancel');
  assert.equal(greyed.decision.buttons.where, 'bottom right');
  const hand = adviceFacts({ game: game(), me: 1, prompt: { input: 'InputConfirmMulligan', ok: 'Keep', cancel: 'Mulligan', okEnabled: true, cancelEnabled: true, mulligan: { keep: 7 } }, buttons });
  assert.deepEqual(hand.decision.buttons, { where: 'under the opening hand, in the middle of the screen', keep: 'Keep 7', mulligan: 'Mulligan' });
});

test('a question\'s dialog and options go in place of the prompt', () => {
  const f = adviceFacts({ game: game(), me: 1, prompt: { input: 'InputPassPriority' }, asks: [{ id: 1, kind: 'choose', purpose: 'scry', message: 'Scry 2', min: 0, max: 2, options: [{ label: 'Forest' }, { label: 'Shock' }] }] });
  assert.deepEqual(f.decision, { dialog: 'choose', purpose: 'scry', message: 'Scry 2', choose: { min: 0, max: 2 }, options: ['Forest', 'Shock'] });
});

test('never includes a card this player can\'t see, or anyone else\'s hand', () => {
  const g = game();
  g.stack = [{ id: 3, kind: 'spell', controller: 2, text: 'Duress', source: { id: 70, name: 'Duress' }, targets: ['card:6'] }];
  const f = adviceFacts({ game: g, me: 1 });
  assert.equal(f.players[1].hand, undefined);
  assert.equal(f.players[1].cardsInHand, 3);
  assert.deepEqual(f.stack[0].targets, ['a hidden card']);
  assert.doesNotMatch(JSON.stringify(f), /"hidden"/);
});

test('a huge board is cut down to fit what the server takes', () => {
  const g = game();
  g.players[0].zones.Battlefield = Array.from({ length: 300 }, (_, i) => ({ id: 1000 + i, name: `Token ${i}`, zone: 'Battlefield', type: 'Creature', text: 'x'.repeat(400) }));
  g.log = Array.from({ length: 80 }, (_, i) => `line ${i} ${'y'.repeat(100)}`);
  assert.ok(JSON.stringify(adviceFacts({ game: g, me: 1 })).length <= MAX_FACTS);
});

test('the guide names the client\'s buttons and keys', () => {
  for (const s of ['Resolve', 'No Attacks', 'No Blocks', 'Auto', 'Mulligan', 'Space', 'Full control', 'Right-click a card']) assert.ok(GUIDE.includes(s), s);
});

