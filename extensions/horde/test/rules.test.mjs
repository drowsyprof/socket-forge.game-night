import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { banned, parseList } from '../src/bans.mjs';
import { planeswalkerAttacks } from '../src/player.mjs';
import { DEFAULT_DECK, deckRules, library, PRESETS, rulesCards, setOptions, tableRules, tokensOf, withDeckRules, withTokens } from '../src/rules.mjs';

const manifest = JSON.parse(readFileSync(new URL('../extension.json', import.meta.url), 'utf8'));
const defaults = Object.fromEntries(manifest.modes[0].options.map(o => [o.id, o.default]));

/** The options after the program has set them for this many survivors, and what it remembers. */
function set(options, survivors, data) {
  const r = setOptions(options, survivors, data);
  return { options: { ...options, ...r.options }, data: r.data };
}
const chosen = (ruleset, survivors) => set({ ...defaults, ruleset }, survivors).options;

test('each ruleset has the numbers and the rules cards of its page', () => {
  const classic = chosen('classic', 2);
  assert.deepEqual([classic.life, classic['setup-turns'], classic.bans], [40, 3, '']);
  assert.deepEqual(rulesCards(tableRules(classic), DEFAULT_DECK), ['Horde Rules', 'Horde Setup: Three Turns', 'Horde Wave: Tokens and a Card', "Horde Can't Block", 'Horde Falls: Library and Creatures']);
  const open = rulesCards(tableRules(chosen('opensource', 3)), DEFAULT_DECK);
  assert.ok(open.includes('Horde Setup: Two Turns') && open.includes('Horde Attacks Planeswalkers'));
  const deck = { ...DEFAULT_DECK, wave: 'uncommon', block: 'defenders', noHand: true };
  assert.deepEqual(rulesCards(tableRules(chosen('hordemagic', 4)), deck), ['Horde Rules', 'Horde Setup: Three Turns', 'Horde Wave: Until Uncommon', 'Horde Blocks with Defenders', 'Horde Falls: Library and Battlefield', 'Horde Has No Hand']);
});

test('your own rules start from the last ruleset, and have their numbers for each number of survivors', () => {
  let s = set({ ...defaults, ruleset: 'hordemagic' }, 2);
  assert.equal(s.options.life, 85);
  s = set({ ...s.options, ruleset: 'custom' }, 2, s.data);
  assert.deepEqual([s.options.life, s.options.falls], [85, 'battlefield'], 'nothing changes yet');
  s = set({ ...s.options, life: 33, 'setup-turns': 0 }, 2, s.data);
  assert.deepEqual(rulesCards(tableRules(s.options), DEFAULT_DECK).slice(0, 2), ['Horde Rules', 'Horde Wave: Tokens and a Card'], 'no setup turns, no setup card');
  s = set(s.options, 3, s.data);
  assert.deepEqual([s.options.life, s.options['setup-turns']], [70, 3]);
  s = set({ ...s.options, life: 50 }, 2, s.data);
  assert.equal(s.options.life, 33);
  assert.equal(set(s.options, 3, s.data).options.life, 50);
});

test('a ruleset brings its ban list, and the leader can choose another', () => {
  let s = set({ ...defaults, ruleset: 'wiki' }, 1);
  assert.equal(s.options.bans, 'horde:Open Source and MTG Wiki');
  s = set({ ...s.options, bans: '' }, 2, s.data);
  assert.equal(s.options.bans, '');
  s = set({ ...s.options, ruleset: 'hordemagic' }, 2, s.data);
  assert.equal(s.options.bans, 'horde:HordeMagic.com');
  for (const p of Object.values(PRESETS)) if (p.bans) assert.ok(existsSync(new URL(`../ban-lists/${p.bans.replace('horde:', '')}.txt`, import.meta.url)), p.bans);
});

test("a deck's rules are in its tags", () => {
  assert.deepEqual(deckRules(['format:other']), DEFAULT_DECK);
  const rules = { library: [45, 60, 75, 100], wave: 'uncommon', block: 'defenders', noHand: true, tokenType: 'Sorcery' };
  const tags = withDeckRules(['mine', 'horde:wave=tokens'], rules);
  assert.ok(tags.includes('mine') && tags.includes('horde:library=45/60/75/100') && !tags.includes('horde:wave=tokens'));
  assert.deepEqual(deckRules(tags), rules);
  for (const t of ['horde:wave=sideways', 'horde:tokens=Land', 'horde:library=45/60', 'horde:library=a/b/c/d']) assert.throws(() => deckRules([t]), RangeError);
});

test("a deck's tokens are in its tags, beside its rules", () => {
  const tags = withTokens(['mine', 'token:b_2_2_zombie=M11|5', 'horde:token:old=1'], { u_2_2_zombie: 5, b_2_2_zombie: 55, c_0_0_none: 0 });
  assert.deepEqual(tags, ['mine', 'token:b_2_2_zombie=M11|5', 'horde:token:b_2_2_zombie=55', 'horde:token:u_2_2_zombie=5']);
  assert.deepEqual(tokensOf(tags), { b_2_2_zombie: 55, u_2_2_zombie: 5 });
  const ruled = withDeckRules(tags, { wave: 'uncommon' });
  assert.deepEqual([tokensOf(ruled), deckRules(ruled).wave], [tokensOf(tags), 'uncommon'], 'changing the rules keeps the tokens');
  for (const t of ['horde:token:b_2_2_zombie=lots', 'horde:token:b_2_2_zombie=0', 'horde:token:=5']) assert.throws(() => tokensOf([t]), RangeError);
});

test("the Horde's library is cut to the survivors", () => {
  const deck = { name: 'Rats', sections: { Main: [{ name: 'Horde Rat', count: 8 }, { name: 'Grave Titan', count: 2 }] } };
  const made = library(deck, { ...DEFAULT_DECK, library: [5, 0, 0, 99] }, 1, () => 0.3);
  assert.equal(made.sections.Main.reduce((n, c) => n + c.count, 0), 5);
  assert.equal(library(deck, DEFAULT_DECK, 2).sections.Main.reduce((n, c) => n + c.count, 0), 10, 'all of it');
  assert.throws(() => library(deck, { ...DEFAULT_DECK, library: [0, 0, 0, 99] }, 4), /has 10 cards/);
});

test('cards banned by typing them', () => {
  assert.deepEqual(banned(['Moat', 'Dread'], ['moat', 'Forest']), ['Moat']);
  assert.deepEqual(parseList('# mine\nMoat\r\n\n Dread \nMoat'), ['Moat', 'Dread']);
});

test("attacks on planeswalkers: heads, one creature for each loyalty; tails, none", () => {
  const q = { attackers: [{ id: 1, defender: 10 }, { id: 2, defender: 10 }, { id: 3, defender: 10 }], defenders: [{ id: 10, player: true }, { id: 20, planeswalker: true, loyalty: 2 }] };
  assert.equal(Object.values(planeswalkerAttacks(q, () => 0.1).assign).filter(d => d === 20).length, 2);
  assert.deepEqual(planeswalkerAttacks(q, () => 0.9).assign, {});
  assert.equal(planeswalkerAttacks({ ...q, defenders: q.defenders.slice(0, 1) }), null);
});

