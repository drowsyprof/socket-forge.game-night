import test from 'node:test';
import assert from 'node:assert/strict';
import { compactOpponents, compactCardHeight, opponentCardHeight, hoverCommander, pileGap, MIN_CARD } from '../src/game/layout.js';

test('compact columns start at three opponents', () => {
  assert.equal(compactOpponents(1), false);
  assert.equal(compactOpponents(2), false, 'a 3-player game keeps the wide layout');
  assert.equal(compactOpponents(3), true);
  assert.equal(compactOpponents(5), true);
});

test('a 5-player game at 1920×970 fits the stack to the height', () => {
  // Four columns of 480px; the opponents' row is about 370px tall.
  const c = opponentCardHeight(4, 1920, 370);
  assert.ok(c >= 90 && c <= 105, `got ${c}`);
  // Everything stacked fits in the height.
  assert.ok(c * 3.06 + 62 <= 370);
});

test('narrow columns shrink cards so the four piles and their labels fit across', () => {
  for (const w of [200, 260, 320, 480]) {
    const c = compactCardHeight(w, 2000);
    assert.ok(4 * 0.5 * c + 3 * pileGap(c) <= w - 12, `piles overflow at ${w}px: card ${c}`);
    // Pile centres stay far enough apart for a 52px label.
    assert.ok(0.5 * c + pileGap(c) >= 52);
  }
});

test('a 5-player game at 1024×640 still gets readable cards', () => {
  // Four columns of 256px, about 236px tall: the height decides, not the phase markers.
  assert.ok(opponentCardHeight(4, 1024, 236) >= 50);
});

test('more opponents means smaller cards when the width decides', () => {
  const four = opponentCardHeight(3, 900, 600), six = opponentCardHeight(5, 900, 600);
  assert.ok(six < four);
});

test('hovering a compact portrait shows the first commander that can be seen', () => {
  const cards = new Map([[1, { id: 1, hidden: true }], [2, { id: 2, name: 'Estrid, the Masked' }]]);
  assert.equal(hoverCommander({ commanders: [1, 2] }, cards).name, 'Estrid, the Masked');
  assert.equal(hoverCommander({ commanders: [] }, cards), null);
  assert.equal(hoverCommander({}, cards), null, 'not a Commander game');
});

test('a battlefield keeps the window\'s card size until its rows would not fit, then shrinks', async () => {
  const { fieldCardHeight } = await import('../src/game/layout.js');
  assert.equal(fieldCardHeight({ base: 150, width: 1900, front: 5, lands: 3, piles: 3 }), 150, 'room to spare');
  const c = fieldCardHeight({ base: 150, width: 1400, front: 12, lands: 4, piles: 3 });
  assert.ok(c < 150);
  assert.ok(12 * c + 11 * 8 + 1.5 * c + 2 * 10 + 30 <= 1400, 'twelve tiles and the piles fit across');
  assert.ok(fieldCardHeight({ base: 150, width: 1400, front: 4, lands: 20, piles: 3 }) < 80, 'a long land row shrinks it too');
  assert.equal(fieldCardHeight({ base: 150, width: 300, front: 40, piles: 4 }), 34, 'never below the smallest card');
  assert.equal(fieldCardHeight({ base: 150, width: 0, front: 9 }), 150, 'before it is measured');
});

test('a side-by-side column with many permanents fits them by itself, its piles being above its rows', async () => {
  const { fieldCardHeight, MIN_CARD } = await import('../src/game/layout.js');
  // A column 470px wide at 104px cards holding nine permanents in front (the crowded column in four-player games).
  const c = fieldCardHeight({ base: 104, width: 470, front: 9, lands: 3, piles: 0 });
  assert.ok(c < 104 && c >= MIN_CARD, `${c}`);
  assert.ok(9 * c + 8 * 8 + 30 <= 470, 'the front row fits the column');
  assert.equal(fieldCardHeight({ base: 104, width: 470, front: 3, lands: 3, piles: 0 }), 104, 'a quiet column keeps its size');
});

test('your lands row leaves a gap where your portrait crosses it', async () => {
  const { landsGap } = await import('../src/game/layout.js');
  const row = { left: 100, right: 1100, top: 500, bottom: 560 };
  assert.deepEqual(landsGap(row, { left: 400, right: 700, top: 470, bottom: 590 }), { left: 290, right: 610 });
  assert.equal(landsGap(row, { left: 400, right: 700, top: 300, bottom: 480 }), null, 'above the row');
  assert.equal(landsGap(row, { left: 1200, right: 1400, top: 470, bottom: 590 }), null, 'past its end');
  assert.deepEqual(landsGap(row, { left: 50, right: 300, top: 470, bottom: 590 }), { left: 0, right: 210 }, 'over its start');
  assert.deepEqual(landsGap(row, { left: 900, right: 1300, top: 470, bottom: 590 }), { left: 790, right: 1000 }, 'over its end');
  assert.equal(landsGap(null, row), null);
});

test('as many lands go before the portrait as fit there', async () => {
  const { fitsIn } = await import('../src/game/layout.js');
  assert.equal(fitsIn(6, 290, 90, 8), 3);
  assert.equal(fitsIn(2, 290, 90, 8), 2);
  assert.equal(fitsIn(6, 50, 90, 8), 0);
  assert.equal(fitsIn(6, 0, 90, 8), 0);
});

test('the lands row shrinks its cards for the room the portrait takes', async () => {
  const { fieldCardHeight } = await import('../src/game/layout.js');
  const open = fieldCardHeight({ base: 150, width: 1400, lands: 9, piles: 3 });
  const skipped = fieldCardHeight({ base: 150, width: 1400, lands: 9, piles: 3, skip: 400 });
  assert.ok(skipped < open, `${skipped} < ${open}`);
  assert.equal(fieldCardHeight({ base: 150, width: 1900, lands: 2, piles: 3, skip: 400 }), 150, 'room to spare');
});

// A land you hover zooms by the hover setting, tilted when tapped, and rises over its row
// (style.css). Your floating mana follows your last land, so while you can pay with it the orbs
// must stay above that zoomed land, or the land covers the first of them and keeps its hover.
test('orbs you can pay with sit above a zoomed card on the battlefield', async () => {
  const { readFile } = await import('node:fs/promises');
  const css = (await readFile(new URL('../src/style.css', import.meta.url), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
  const z = selector => {
    const rule = css.split('}').find(r => r.split('{')[0].trim() === selector);
    assert.ok(rule, `${selector} has a rule`);
    return Number(/z-index:\s*(\d+)/.exec(rule)?.[1] ?? 0);
  };
  assert.ok(z('.manaorbs .orb.spendable') > z('.field .card:hover, .lane .card:hover'));
});

import { LAYOUTS, DEFAULT_LAYOUT, tableShape, chosenLayout, nextLayout, seatOrder, opponentTeams, arrange, seatCardHeight, unturn } from '../src/game/layout.js';

const pl = (id, opponents) => ({ id, opponents });

test('a table with teammates or four free-for-all players has layouts to choose from', () => {
  assert.equal(tableShape(0, 1), null, '1v1');
  assert.equal(tableShape(0, 2), null);
  assert.equal(tableShape(0, 3), 'four');
  assert.equal(tableShape(0, 5), null);
  assert.equal(tableShape(1, 2), 'teams', '2v2');
  assert.equal(tableShape(4, 1), 'teams', 'a Horde team of five');
});

test('the saved layout is used only when it is one of the shape’s', () => {
  assert.equal(chosenLayout('teams', {}), DEFAULT_LAYOUT.teams);
  assert.equal(chosenLayout('teams', { teams: 'column' }), 'column');
  assert.equal(chosenLayout('four', { four: 'column' }), DEFAULT_LAYOUT.four, 'the ally column is no free-for-all layout');
  assert.equal(chosenLayout('four', { four: 'table' }), 'table');
  assert.equal(chosenLayout(null, { teams: 'sides' }), 'top');
  for (const [shape, id] of Object.entries(DEFAULT_LAYOUT)) assert.ok(LAYOUTS[shape].some(([x]) => x === id));
});

test('V goes through a shape’s layouts and back to the first', () => {
  assert.equal(nextLayout('teams', 'sides'), 'column');
  assert.equal(nextLayout('teams', 'column'), 'top');
  assert.equal(nextLayout('teams', 'top'), 'sides');
  assert.equal(nextLayout('four', 'table'), 'top');
  assert.equal(nextLayout(null, 'top'), 'top');
});

test('the player after you sits on your left', () => {
  const ps = [pl(1), pl(2), pl(3), pl(4)];
  assert.deepEqual(seatOrder(ps, 3).map(p => p.id), [4, 1, 2]);
  assert.deepEqual(seatOrder(ps, 1).map(p => p.id), [2, 3, 4]);
});

test('opponents are grouped by team', () => {
  // 2v2v2 seen from player 1 (teammate 2): 3 and 4 a team, 5 and 6 a team.
  const opps = [pl(3, [1, 2, 5, 6]), pl(4, [1, 2, 5, 6]), pl(5, [1, 2, 3, 4]), pl(6, [1, 2, 3, 4])];
  assert.deepEqual(opponentTeams(opps).map(t => t.map(p => p.id)), [[3, 4], [5, 6]]);
  // A free-for-all: everyone's alone.
  const ffa = [pl(2, [1, 3, 4]), pl(3, [1, 2, 4]), pl(4, [1, 2, 3])];
  assert.deepEqual(opponentTeams(ffa).map(t => t.map(p => p.id)), [[2], [3], [4]]);
});

const ids = side => side.map(s => s.player.id);

test('Sides: one or two teammates below the enemy row, more in full-height strips', () => {
  const horde = [[pl(9)]];
  let a = arrange('sides', [pl(2)], horde);
  assert.deepEqual([ids(a.left), ids(a.right), a.leftFull, a.rightFull, a.turned], [[2], [], false, false, true]);
  a = arrange('sides', [pl(2), pl(3)], horde);
  assert.deepEqual([ids(a.left), ids(a.right), a.leftFull, a.rightFull], [[2], [3], false, false]);
  a = arrange('sides', [pl(2), pl(3), pl(4)], horde);
  assert.deepEqual([ids(a.left), ids(a.right), a.leftFull, a.rightFull], [[2, 3], [4], true, false]);
  a = arrange('sides', [pl(2), pl(3), pl(4), pl(5)], horde);
  assert.deepEqual([ids(a.left), ids(a.right), a.leftFull, a.rightFull], [[2, 3], [4, 5], true, true]);
  assert.deepEqual(a.top.map(g => g.team), ['enemy']);
  assert.equal(a.teams, false, 'one enemy team needs no labels');
});

test('Ally column: every teammate upright at the left, the full height', () => {
  const a = arrange('column', [pl(2), pl(3), pl(4)], [[pl(9)]]);
  assert.deepEqual([ids(a.left), a.right.length, a.leftFull, a.turned], [[2, 3, 4], 0, true, false]);
});

test('Top row with teams: allies first, then each enemy team', () => {
  const a = arrange('top', [pl(2)], [[pl(3), pl(4)], [pl(5), pl(6)]]);
  assert.deepEqual(a.top.map(g => [g.team, g.players.map(p => p.id)]), [['ally', [2]], ['enemy', [3, 4]], ['enemy2', [5, 6]]]);
  assert.equal(a.teams, true);
  assert.equal(a.left.length + a.right.length, 0);
});

test('Sides with two enemy teams labels them in the top row', () => {
  const a = arrange('sides', [pl(2)], [[pl(3), pl(4)], [pl(5), pl(6)]]);
  assert.deepEqual(a.top.map(g => g.team), ['enemy', 'enemy2']);
  assert.equal(a.teams, true);
});

test('Table: left and right opponents turned, the third across', () => {
  const a = arrange('table', [], [[pl(2)], [pl(3)], [pl(4)]]);
  assert.deepEqual([ids(a.left), ids(a.right), a.top[0].players.map(p => p.id), a.leftFull, a.rightFull, a.turned], [[2], [4], [3], true, true, true]);
});

test('a free-for-all keeps one top row with no labels', () => {
  const a = arrange('top', [], [[pl(2)], [pl(3)], [pl(4)], [pl(5)]]);
  assert.deepEqual(a.top.map(g => [g.team, g.players.length]), [['enemy', 4]]);
  assert.equal(a.teams, false);
});

test('a strip board fits its cards to its height, never above the main board', () => {
  assert.equal(seatCardHeight(600, 2000, 96), 96);
  const c = seatCardHeight(480, 200, 96);
  assert.ok(c * 2.04 + 44 <= 200 && c >= MIN_CARD, `got ${c}`);
  assert.equal(seatCardHeight(0, 0, 96), MIN_CARD);
});

test('a slide on a turned board is turned back into its frame', () => {
  assert.deepEqual(unturn(10, 0, 90), { dx: 0, dy: -10 });
  assert.deepEqual(unturn(0, 10, 90), { dx: 10, dy: 0 });
  assert.deepEqual(unturn(10, 0, 270), { dx: 0, dy: 10 });
  assert.deepEqual(unturn(3, 4, 0), { dx: 3, dy: 4 });
});

test('with no room after your portrait, every land goes before it', async () => {
  const { gapRoom } = await import('../src/game/layout.js');
  const gap = { left: 290, right: 560 };
  assert.deepEqual(gapRoom(gap, 400, 140), { skip: 270, allBefore: false }, 'room after it');
  assert.deepEqual(gapRoom(gap, 0, 140), { skip: 270, allBefore: true }, 'the portrait reaches the end of the row');
  assert.deepEqual(gapRoom(gap, 60, 140), { skip: 330, allBefore: true }, 'less than half a land after it');
  assert.deepEqual(gapRoom(null, 0, 140), { skip: 0, allBefore: false }, 'no portrait across the row');
});
