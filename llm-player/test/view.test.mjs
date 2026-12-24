import test from 'node:test';
import assert from 'node:assert/strict';
import { decisionView, cardView, roleView } from '../src/view.mjs';

const elves = { id: 70, name: 'Llanowar Elves', cost: '{G}', type: 'Creature - Elf Druid', text: '{T}: Add {G}.', power: 1, toughness: 1, sick: true, tapped: false };
const game = {
  turn: 3, phase: 'MAIN1', activePlayer: 1,
  players: [
    { id: 0, name: 'Ada', life: 18, counts: { Hand: 5, Library: 30 }, zones: { Hand: [{ id: 9, hidden: true }], Battlefield: [{ id: 8, name: 'Mogg Fanatic', power: 1, toughness: 1, tapped: true }], Graveyard: [], Exile: [] } },
    { id: 1, name: 'LLM 1', life: 20, mana: { G: 1 }, counts: { Hand: 2, Library: 33 }, zones: { Hand: [elves, { id: 84, name: 'Forest', type: 'Basic Land - Forest' }], Battlefield: [], Graveyard: [{ id: 5, name: 'Shock' }], Exile: [] } },
  ],
  stack: [], selection: { actionable: [70, 84], targets: [] }, log: ['a', 'b', 'c'],
};

test('the view shows the seat its own hand and only a count of the others\'', () => {
  const v = decisionView({ state: { me: 1, board: game }, prompt: { input: 'InputPassPriority', message: 'Priority', ok: 'OK', okEnabled: true }, asks: [] });
  const [ada, me] = v.players;
  assert.equal(ada.hand, undefined);
  assert.equal(ada.handCount, 5);
  assert.equal(me.you, true);
  assert.deepEqual(me.hand.map(c => c.name), ['Llanowar Elves', 'Forest']);
  assert.equal(me.hand[0].pt, '1/1');
  assert.equal(me.hand[0].summoningSick, true);
  assert.deepEqual(me.graveyard, ['Shock']);
  assert.deepEqual(me.manaPool, { G: 1 });
  assert.equal(v.activePlayer, 'LLM 1');
  assert.equal(v.phase, 'Main 1');
  assert.deepEqual(v.actionable, [70, 84]);
  assert.deepEqual(v.prompt, { input: 'InputPassPriority', message: 'Priority', ok: 'OK' });
});

test('an open question replaces the prompt in the view', () => {
  const ask = { id: 4, kind: 'choose', message: 'Choose a mode', min: 1, max: 1, options: [{ i: 0, label: 'Destroy', ref: 'card:8' }], error: 'Choose 1.' };
  const v = decisionView({ state: { me: 1, board: game }, prompt: { input: 'InputPassPriority' }, asks: [ask] });
  assert.equal(v.prompt, undefined);
  assert.deepEqual(v.question, { id: 4, kind: 'choose', message: 'Choose a mode', min: 1, max: 1, error: 'Choose 1.', options: [{ i: 0, label: 'Destroy', ref: 'card:8' }] });
});

test('hidden cards are only an id', () => {
  assert.deepEqual(cardView({ id: 3, hidden: true, tapped: false }), { id: 3, hidden: true });
});

test("a face-down card shows the seat the face it hides when the server sent it", () => {
  const mine = cardView({ id: 12, name: '', type: 'Creature', power: 2, toughness: 2, faceDown: true,
    face: { name: 'Exalted Angel', cost: '{4}{W}{W}', type: 'Creature - Angel', text: 'Flying, lifelink', power: 4, toughness: 5 } });
  assert.deepEqual(mine.face, { name: 'Exalted Angel', cost: '{4}{W}{W}', type: 'Creature - Angel', pt: '4/5', text: 'Flying, lifelink' });
  assert.equal(mine.faceDown, true);
  assert.equal('face' in cardView({ id: 13, name: '', faceDown: true, power: 2, toughness: 2 }), false);
});

test('a hidden-role game gives the LLM its role, objective and the roles it knows, by name', () => {
  const players = [{ id: 1, name: 'Ann' }, { id: 2, name: 'Claude' }];
  const role = { id: 'role', title: 'You are the Outlaw', data: { role: 'outlaw', objective: 'Eliminate the Sheriff.', roles: [{ seat: 0, player: 1, role: 'sheriff' }, { seat: 1, player: 2, role: 'outlaw' }] } };
  const v = roleView([role], players);
  assert.deepEqual(v, { yours: 'outlaw', objective: 'Eliminate the Sheriff.', known: [{ player: 'Ann', role: 'sheriff' }, { player: 'Claude', role: 'outlaw' }], secret: true, remember: v.remember });
  assert.equal(roleView([{ id: 'x', title: 'Hello' }], players), null);
  const d = decisionView({ asks: [] }, { notes: [role, { id: 'x', title: 'Horde', text: 'It has 12 cards.' }], status: 'Ann is the Sheriff' });
  assert.deepEqual([d.role.yours, d.notes, d.status], ['outlaw', [{ title: 'Horde', text: 'It has 12 cards.' }], 'Ann is the Sheriff']);
});
