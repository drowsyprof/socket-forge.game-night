import test from 'node:test';
import assert from 'node:assert/strict';
import { addToDeck, deckCards, hasNextRound, left, newBuilder, poolLeft, removeFromDeck, runLine, limitedDeck, toggleCommander } from '../src/drafts/limited.js';

const event = {
  kind: 'draft', name: 'M20 2026-11-26 20.00',
  sections: {
    Commander: [],
    Main: [{ name: 'Shock', set: 'M20', mv: 1, count: 1 }],
    Sideboard: [{ name: 'Shock', set: 'M20', mv: 1, count: 1 }, { name: 'Grizzly Bears', set: 'M20', mv: 2, count: 1 }, { name: 'Forest', set: 'M20', mv: 0, group: 'land', count: 1 }],
  },
};

test("a commander comes from the pool and leaves the deck's count of it", () => {
  const b = newBuilder(event);
  addToDeck(b, 'Grizzly Bears');
  assert.ok(toggleCommander(b, 'Grizzly Bears'));
  assert.equal(b.deck['Grizzly Bears'], undefined, 'moved out of the deck');
  assert.equal(left(b, 'Grizzly Bears'), 0);
  assert.ok(toggleCommander(b, 'Grizzly Bears'));
  assert.equal(left(b, 'Grizzly Bears'), 1, 'back to the pool');
});

test("a run's line and its next round", () => {
  const run = { round: 2, rounds: 3, wins: 1, losses: 0, played: true };
  assert.equal(runLine(run), 'Round 2 of 3 · 1–0');
  assert.equal(hasNextRound(run), true);
  assert.equal(hasNextRound({ ...run, played: false }), false, 'not before the round is played');
  assert.equal(hasNextRound({ ...run, round: 3 }), false, 'not after the last');
  assert.equal(runLine(null), '');
});

import { deckOne, draftPicks, draftTitle, fitsPool, packKey, previewSpot, roundStart, sideboardOne, splitPicks, startDeck } from '../src/drafts/limited.js';

const draft = {
  draft: 'booster', round: 2, rounds: 3, pick: 4, pass: 'right', players: 8,
  pack: [{ i: 0, name: 'Shock' }, { i: 1, name: 'Opt' }],
  picked: { Sideboard: [{ name: 'Shock', set: 'M20', count: 1 }, { name: 'Shock', set: 'M19', count: 1 }, { name: 'Opt', set: 'M20' }] },
};

test("the draft's header names the pack and pick, or the Winston pile", () => {
  assert.equal(draftTitle(draft), 'Pack 2 of 3 · Pick 4 · 2 cards');
  assert.equal(draftTitle({ draft: 'winston', pile: 1, piles: 3, deckLeft: 80, pack: [{}] }), 'Pile 1 of 3 · 1 card · 80 left in the deck');
  assert.equal(draftTitle(null), '');
  assert.notEqual(packKey(draft), packKey({ ...draft, pick: 5 }));
  assert.equal(roundStart(draft), false);
  assert.equal(roundStart({ ...draft, pick: 1 }), true);
  assert.equal(roundStart({ draft: 'winston', pick: 1 }), false);
});

test('picks go to the deck and move to and from the sideboard by name', () => {
  const picks = draftPicks(draft);
  assert.deepEqual(picks.map(c => [c.name, c.set, c.count]), [['Shock', 'M20', 1], ['Shock', 'M19', 1], ['Opt', 'M20', 1]]);
  const side = {};
  assert.ok(sideboardOne(side, picks, 'Shock'));
  assert.ok(sideboardOne(side, picks, 'Shock'));
  assert.equal(sideboardOne(side, picks, 'Shock'), false, 'only two were picked');
  let s = splitPicks(picks, side);
  assert.deepEqual(s.deck.map(c => c.name), ['Opt']);
  assert.deepEqual(s.side.map(c => [c.name, c.set, c.count]), [['Shock', 'M20', 1], ['Shock', 'M19', 1]]);
  assert.ok(deckOne(side, 'Shock'));
  assert.equal(deckOne(side, 'Opt'), false);
  s = splitPicks(picks, side);
  assert.deepEqual(s.deck.map(c => [c.name, c.set]), [['Shock', 'M19'], ['Opt', 'M20']]);
  assert.ok(deckOne(side, 'Shock'));
  assert.deepEqual(side, {});
});

test("a drafted event's deck starts with the picks kept out of the sideboard", () => {
  const b = newBuilder({ kind: 'draft', name: 'x', sections: { Sideboard: [{ name: 'Shock', count: 2 }, { name: 'Opt', count: 1 }] } });
  assert.ok(startDeck(b, { Shock: 1 }));
  assert.deepEqual(b.deck, { Shock: 1, Opt: 1 });
  assert.equal(startDeck(b, {}), false, 'a deck with cards is left alone');
  const all = newBuilder({ kind: 'draft', name: 'y', sections: { Sideboard: [{ name: 'Opt', count: 1 }] } });
  assert.equal(startDeck(all, { Opt: 1 }), false, 'everything sideboarded');
});

test("the pool's filter matches text and colours", () => {
  const bolt = { name: 'Lightning Bolt', type: 'Instant', colors: 'R' };
  const golem = { name: 'Stone Golem', type: 'Artifact Creature — Golem', colors: '' };
  assert.ok(fitsPool(bolt, { query: 'bolt' }));
  assert.ok(fitsPool(golem, { query: 'golem' }), 'by type');
  assert.equal(fitsPool(bolt, { colors: ['U'] }), false);
  assert.ok(fitsPool(bolt, { colors: ['U', 'R'] }));
  assert.ok(fitsPool(golem, { colors: ['C'] }));
  assert.equal(fitsPool(bolt, { colors: ['C'] }), false);
});

test('the preview sits beside the card, inside the window', () => {
  const view = { width: 1000, height: 800 };
  assert.deepEqual(previewSpot({ left: 100, right: 200, top: 300, height: 100 }, view), { left: 212, top: 140 });
  assert.equal(previewSpot({ left: 800, right: 900, top: 300, height: 100 }, view).left, 488, 'to the left near the right edge');
  assert.equal(previewSpot({ left: 100, right: 200, top: 750, height: 40 }, view).top, 372, 'kept above the bottom');
});

import { draftNotes } from '../src/drafts/limited.js';

test("the draft's notes list each card's noted values", () => {
  assert.deepEqual(draftNotes({ notes: { 'Paliano Vanguard': ['Elf', 'Goblin'], 'Cogwork Spy': [], 'Noble Banneret': ['Llanowar Elves'] } }),
    [{ card: 'Noble Banneret', text: 'Llanowar Elves' }, { card: 'Paliano Vanguard', text: 'Elf, Goblin' }]);
  assert.deepEqual(draftNotes(null), []);
});

import { chooseCommander, choosePartner, commandersOf, mainCount, partnerChoices } from '../src/drafts/limited.js';

const cmdEvent = {
  kind: 'draft', name: 'CMR', mainMin: 59, commanderDraft: true,
  sections: { Sideboard: [{ name: 'Tormod, the Desecrator', count: 1 }, { name: 'Kamahl, Heart of Krosa', count: 1 }, { name: 'Shock', count: 3 }] },
  commanders: [
    { name: 'Tormod, the Desecrator', partner: true, partners: ['Kamahl, Heart of Krosa', 'The Prismatic Piper'] },
    { name: 'Kamahl, Heart of Krosa', partner: true, partners: ['Tormod, the Desecrator'] },
    { name: 'The Prismatic Piper', free: true, partner: true, partners: ['Tormod, the Desecrator'] },
    { name: 'Faceless One', free: true },
  ],
};

test("a Commander draft's commander comes from Forge's candidates, a free one without a copy", () => {
  const b = newBuilder(cmdEvent);
  assert.equal(b.mainMin, 59);
  assert.equal(chooseCommander(b, 'Shock'), false, 'not a candidate');
  addToDeck(b, 'Tormod, the Desecrator');
  assert.ok(chooseCommander(b, 'Tormod, the Desecrator'));
  assert.equal(b.deck['Tormod, the Desecrator'], undefined, 'out of the deck: the pool has one');
  assert.deepEqual(partnerChoices(b).map(c => c.name), ['Kamahl, Heart of Krosa', 'The Prismatic Piper']);
  assert.ok(choosePartner(b, 'The Prismatic Piper'));
  assert.deepEqual(commandersOf(b), ['Tormod, the Desecrator', 'The Prismatic Piper']);
  assert.equal(choosePartner(b, 'Faceless One'), false, "can't partner Tormod");
  assert.deepEqual(commandersOf(b), ['Tormod, the Desecrator'], 'the old partner is gone');
  assert.equal(addToDeck(b, 'Faceless One'), false, 'a free commander is never in the main deck');
  assert.ok(chooseCommander(b, 'Faceless One'));
  assert.deepEqual(partnerChoices(b), [], 'Faceless One takes no partner here');
  assert.equal(left(b, 'Tormod, the Desecrator'), 1, 'back in the pool');
  addToDeck(b, 'Shock');
  assert.equal(mainCount(b), 1);
  assert.deepEqual(limitedDeck(b).commander, [{ name: 'Faceless One', count: 1 }]);
});

import { secondsLeft, tableSeats } from '../src/drafts/limited.js';

test('a table draft shows the seats in passing order, the timer and who waits', () => {
  const d = { pass: 'left', round: 1, rounds: 3, waiting: true, pack: [], table: { me: 1, seats: [{ name: 'Host', packs: 2 }, { name: 'Sam', packs: 0 }, { name: 'Forge AI 3', ai: true, packs: 1 }] } };
  const seats = tableSeats(d);
  assert.deepEqual(seats.map(s => [s.name, !!s.me, !!s.next, !!s.from]), [['Host', false, false, true], ['Sam', true, false, false], ['Forge AI 3', false, true, false]]);
  assert.deepEqual(tableSeats({ ...d, pass: 'right' }).filter(s => s.next).map(s => s.name), ['Host']);
  assert.deepEqual(tableSeats({}), []);
  assert.equal(draftTitle(d), 'Pack 1 of 3 · waiting for a pack');
  assert.notEqual(packKey(d), packKey({ ...d, waiting: false, pick: 1, pack: [{}] }));
  assert.equal(secondsLeft({ pickEnds: 10_500 }, 1_000), 10);
  assert.equal(secondsLeft({ pickEnds: 500 }, 1_000), 0);
  assert.equal(secondsLeft({}), null);
});



const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };

