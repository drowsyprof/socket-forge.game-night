// A Horde deck's tokens in the editor: their counts and printings, kept in the deck's tags.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromHost, newDeck, saveMessage, sectionsMessage, snapshot, chooseTokenArt } from '../src/decks/deckEdit.js';
import { applyTokenLines, findTokens, hordeTokenRows, listedTokens, readTokenLines, setToken, takeTokenCards, tokenCount, tokenLines, withTokenLines } from '../src/decks/hordeTokens.js';

const ZOMBIE = { script: 'b_2_2_zombie', name: 'Zombie', type: 'Creature - Zombie', colors: 'B', pt: '2/2', img: 't:b_2_2_zombie' };
const BLUE = { script: 'u_2_2_zombie', name: 'Zombie', type: 'Creature - Zombie', colors: 'U', pt: '2/2', img: 't:u_2_2_zombie' };
const GIANT = { script: 'b_5_5_zombie_giant', name: 'Zombie Giant', type: 'Creature - Zombie Giant', colors: 'B', pt: '5/5', img: 't:b_5_5_zombie_giant' };
const TREASURE = { script: 'c_a_treasure_sac', name: 'Treasure', type: 'Artifact - Treasure', colors: '', text: 'Add one mana of any color.', img: 't:c_a_treasure_sac' };
const ALL = [ZOMBIE, BLUE, GIANT, TREASURE];
const horde = () => ({ ...newDeck('hordedeck'), name: 'Dead' });

test('how many of each token is a change to save, and comes back from the tags', () => {
  const deck = horde(), before = snapshot(deck);
  setToken(deck, 'b_2_2_zombie', 55);
  setToken(deck, 'b_5_5_zombie_giant', '5');
  chooseTokenArt(deck, 'b_2_2_zombie', { set: 'M11', number: '5', img: 't:m11' });
  assert.notEqual(snapshot(deck), before);
  assert.equal(tokenCount(deck), 60);
  const { tags, kind } = saveMessage(deck);
  assert.ok(tags.includes('horde:token:b_2_2_zombie=55') && tags.includes('token:b_2_2_zombie=M11|5'));
  assert.equal(listedTokens(tags), 60);
  const again = fromHost({ id: 'mine:constructed/Dead', name: 'Dead', kind, tags, editable: true, sections: {} });
  assert.deepEqual(again.hordeTokens, { b_2_2_zombie: 55, b_5_5_zombie_giant: 5 });
  assert.equal(snapshot(again), snapshot(deck));
  setToken(again, 'b_2_2_zombie', 0);
  assert.ok(!saveMessage(again).tags.some(t => t.startsWith('horde:token:b_2_2_zombie')), 'none left, no tag');
  for (const [typed, n] of [['-3', 0], ['junk', 0], [5000, 999]]) { setToken(again, 'x', typed); assert.equal(again.hordeTokens.x ?? 0, n); }
  assert.equal(tokenCount(newDeck()), 0);
});

test('the list has the tokens of the deck, then those its cards make', () => {
  const deck = horde();
  setToken(deck, 'b_5_5_zombie_giant', 5);
  setToken(deck, 'b_2_2_zombie', 55);
  chooseTokenArt(deck, 'b_2_2_zombie', { set: 'M11', number: '5', img: 't:m11' });
  const made = [{ script: 'b_2_2_zombie', name: 'Zombie', img: 'x' }, { script: 'c_a_treasure_sac', name: 'Treasure', img: 'y' }];
  assert.deepEqual(hordeTokenRows(deck, ALL, made).map(t => [t.name, t.count, t.pt, t.set, t.img]), [
    ['Zombie', 55, '2/2', 'M11', 't:m11'], ['Zombie Giant', 5, '5/5', null, 't:b_5_5_zombie_giant'], ['Treasure', 0, undefined, null, 't:c_a_treasure_sac'],
  ]);
  assert.deepEqual(hordeTokenRows(deck, null).map(t => t.name), ['b_2_2_zombie', 'b_5_5_zombie_giant'], "while Forge's tokens load");
});

test('finds tokens by name, type, color, size and text', () => {
  const found = typed => findTokens(ALL, typed).map(t => t.script);
  assert.deepEqual(found('zombie'), ['b_2_2_zombie', 'u_2_2_zombie', 'b_5_5_zombie_giant']);
  assert.deepEqual(found('blue zombie'), ['u_2_2_zombie']);
  assert.deepEqual(found('5/5'), ['b_5_5_zombie_giant']);
  assert.deepEqual(found('colorless mana'), ['c_a_treasure_sac']);
  assert.equal(found('').length, 4);
});

test('token cards of an older deck become its tokens', () => {
  const deck = fromHost({ name: 'Old', kind: 'constructed', tags: ['format:hordedeck'], sections: { Main: [
    { name: 'Grave Titan', count: 1 }, { name: 'Horde Zombie', set: '', count: 55 }, { name: 'Horde Zombie (u_2_2_zombie)', count: 2 }, { name: 'Horde of Notions', count: 1 }] } });
  takeTokenCards(deck, ALL);
  assert.deepEqual(deck.hordeTokens, { b_2_2_zombie: 55, u_2_2_zombie: 2 });
  assert.deepEqual(sectionsMessage(deck).Main.map(c => c.name), ['Grave Titan', 'Horde of Notions']);
});

test('a decklist as text has the tokens, and is read back to the same ones', () => {
  const deck = horde();
  applyTokenLines(deck, [{ script: 'b_2_2_zombie', count: 55 }, { script: 'u_2_2_zombie', count: 2 }]);
  chooseTokenArt(deck, 'u_2_2_zombie', { set: 'C14', number: '9' });
  assert.deepEqual(tokenLines(deck, ALL), ['55 Horde Zombie', '2 Horde Zombie (u_2_2_zombie)']);
  const lines = tokenLines(deck, ALL, { printings: true });
  const text = withTokenLines('Deck: Dead\r\n\r\nMain:\r\n1 Grave Titan (M11) 97\r\n\r\nSideboard:\r\n1 Swamp\r\n', lines);
  assert.match(text, /Grave Titan \(M11\) 97\n55 Horde Zombie\n2 Horde Zombie \(u_2_2_zombie\) \(C14\) 9\n\nSideboard:/);
  const read = readTokenLines(text, ALL);
  assert.deepEqual(read.tokens, [{ script: 'b_2_2_zombie', count: 55, art: null }, { script: 'u_2_2_zombie', count: 2, art: { set: 'C14', number: '9' } }]);
  assert.match(read.text, /1 Grave Titan/);
  assert.doesNotMatch(read.text, /Horde/);
  const other = horde();
  setToken(other, 'c_a_treasure_sac', 3);
  assert.equal(applyTokenLines(other, read.tokens, { replace: true }), 57);
  assert.deepEqual(saveMessage(other).tags, saveMessage(deck).tags);
  assert.deepEqual(readTokenLines('2x horde zombie\n1 Horde of Notions\n1 Horde Nonesuch', ALL), { tokens: [{ script: 'b_2_2_zombie', count: 2, art: null }], text: '1 Horde of Notions\n1 Horde Nonesuch' });
});
