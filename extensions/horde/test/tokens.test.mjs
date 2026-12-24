import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { byCardName, cardScript, describe, withTokenCards } from '../src/tokens.mjs';

const zombie = { script: 'b_2_2_zombie', name: 'Zombie', type: 'Creature - Zombie', colors: 'B', pt: '2/2', img: 't:b_2_2_zombie' };
const treasure = { script: 'c_a_treasure_sac', name: 'Treasure', type: 'Artifact - Treasure', colors: '', img: 't:c_a_treasure_sac' };

test('the token with the shortest script name keeps the plain name', () => {
  const flying = { ...zombie, script: 'u_2_2_zombie_flying' }, blue = { ...zombie, script: 'u_2_2_zombie' };
  const cards = byCardName([flying, blue, zombie, treasure]);
  assert.deepEqual(Object.fromEntries([...cards].map(([name, t]) => [name, t.script])), {
    'Horde Zombie': 'b_2_2_zombie', 'Horde Zombie (u_2_2_zombie)': 'u_2_2_zombie', 'Horde Zombie (u_2_2_zombie_flying)': 'u_2_2_zombie_flying', 'Horde Treasure': 'c_a_treasure_sac',
  });
});

test('says what it makes', () => {
  assert.equal(describe(zombie), 'a 2/2 black Zombie creature token');
  assert.equal(describe({ ...zombie, type: 'Legendary Artifact Creature - Zombie Golem', colors: 'WUB', pt: '8/8' }), 'an 8/8 white, blue, and black legendary Zombie Golem artifact creature token');
  assert.equal(describe(treasure), 'a colorless Treasure artifact token');
});

test('a token card is a card of the type the deck chooses', () => {
  const creature = cardScript(zombie, 'Horde Zombie', 'Creature');
  for (const line of ['Name:Horde Zombie', 'Colors:black', 'Types:Creature Zombie', 'PT:2/2', 'SVar:HordeToken:b_2_2_zombie']) assert.ok(creature.split('\n').includes(line), line);
  assert.match(creature, /exile it instead and create a 2\/2 black Zombie creature token/);
  const sorcery = cardScript(zombie, 'Horde Zombie', 'Sorcery');
  assert.match(sorcery, /^Types:Sorcery$/m);
  assert.doesNotMatch(sorcery, /^PT:/m);
  assert.match(sorcery, /^A:SP\$ Token \| TokenScript\$ b_2_2_zombie/m);
  assert.match(cardScript(treasure, 'Horde Treasure', 'Creature'), /^Types:Creature\nPT:0\/0$/m);
});

test('our decks have their tokens in their tags, not among their cards', () => {
  const folder = new URL('../decks/', import.meta.url);
  for (const f of readdirSync(folder).filter(f => f.endsWith('.dck'))) assert.doesNotMatch(readFileSync(new URL(f, folder), 'utf8'), /^\d+ Horde /m, f);
});

test("a deck's tokens are cards of its library, by their cards' names", () => {
  const blue = { ...zombie, script: 'u_2_2_zombie' }, cards = byCardName([blue, zombie]);
  const deck = { name: 'Dead', tags: ['mine'], sections: { Main: [{ name: 'Grave Titan', count: 2 }] } };
  assert.deepEqual(withTokenCards(deck, { b_2_2_zombie: 55, u_2_2_zombie: 1 }, cards), {
    ...deck, sections: { Main: [{ name: 'Grave Titan', count: 2 }, { name: 'Horde Zombie', count: 55 }, { name: 'Horde Zombie (u_2_2_zombie)', count: 1 }] },
  });
  assert.throws(() => withTokenCards(deck, { nonesuch: 1 }, cards), /doesn't have: nonesuch/);
  assert.deepEqual(withTokenCards({ sections: {} }, { b_2_2_zombie: 3 }, cards).sections.Main, [{ name: 'Horde Zombie', count: 3 }], 'a deck of nothing else');
});
