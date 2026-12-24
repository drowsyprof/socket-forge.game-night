import test from 'node:test';
import assert from 'node:assert/strict';
import { newGauntletSetup, savedOf, newGauntlet, playOf, renameOf, progressRows, endActions, endHeadline, actionLabel, deckTypeLabel, modesOf, moveOpponent } from '../src/gauntlet/gauntlet.js';

const limits = { minOpponents: 3, maxOpponents: 50, deckTypes: { gauntlet: ['PRECONSTRUCTED_DECK', 'THEME_DECK'], commander: ['PRECON_COMMANDER_DECK'] } };

test('a quick gauntlet needs a deck, 3 to 50 opponents and a kind of opponent deck the server offers', () => {
  const s = newGauntletSetup('gauntlet');
  assert.equal(newGauntlet(s, limits).error, 'Choose your deck.');
  s.deckId = 'test:swarm';
  assert.deepEqual(newGauntlet(s, limits), { kind: 'quick', deck: 'test:swarm', opponents: 3, deckTypes: ['PRECONSTRUCTED_DECK'] });
  s.opponents = 2;
  assert.match(newGauntlet(s, limits).error, /3 to 50/);
  s.opponents = 4;
  s.deckTypes = ['NET_DECK'];
  assert.match(newGauntlet(s, limits).error, /Tick/);
  s.deckTypes = ['THEME_DECK'];
  s.gamesPerMatch = 1;
  assert.deepEqual(newGauntlet(s, limits), { kind: 'quick', deck: 'test:swarm', opponents: 4, deckTypes: ['THEME_DECK'], gamesPerMatch: 1 });
});

test('a Commander gauntlet starts as kind commander, and a contest names its contest', () => {
  const c = newGauntletSetup('commander');
  c.deckId = 'commander:Abzan Armor';
  assert.equal(newGauntlet(c, limits).kind, 'commander');
  assert.deepEqual(newGauntlet(c, limits).deckTypes, ['PRECON_COMMANDER_DECK']);
  const s = { ...newGauntletSetup('gauntlet'), deckId: 'test:swarm', mode: 'contest' };
  assert.equal(newGauntlet(s, limits).error, 'Choose a contest.');
  s.contest = 'LOCKED_DotP Preconstructed';
  assert.deepEqual(newGauntlet(s, limits), { kind: 'contest', deck: 'test:swarm', contest: 'LOCKED_DotP Preconstructed' });
});

test('saved gauntlets are listed by kind, and one with no deck sends the chosen one', () => {
  const list = { saved: [{ name: 'Quick_1', kind: 'gauntlet', deck: 'Swarm' }, { name: 'Commander_1', kind: 'commander' }] };
  assert.deepEqual(savedOf(list, 'commander').map(g => g.name), ['Commander_1']);
  assert.deepEqual(playOf(list.saved[0], 'test:x'), { name: 'Quick_1' });
  assert.deepEqual(playOf(list.saved[1], 'commander:y', 3), { name: 'Commander_1', deck: 'commander:y', gamesPerMatch: 3 });
});

const events = [{ name: 'Abzan Siege', won: 2, lost: 1 }, { name: 'Air Forces' }, { name: 'Random colors deck' }];

test('after a won round the progress shows it won and the next opponent', () => {
  const g = { name: 'Quick_1', round: 0, completed: 1, rounds: 3, outcome: 'nextRound', games: { won: 2, lost: 1 }, gamesPerMatch: 3, events };
  assert.deepEqual(progressRows(g).map(r => r.state), ['won', 'next', 'ahead']);
  assert.equal(progressRows(g)[0].record, '2–1');
  assert.deepEqual(endActions(g.outcome), ['nextRound', 'saveQuit']);
  assert.equal(actionLabel('nextRound', g), 'Next round (2/3)');
  assert.equal(endHeadline(g), 'Round 1 won');
});

test('in the middle of a round the next game is offered, and a lost round ends the gauntlet', () => {
  const mid = { round: 1, completed: 1, rounds: 3, outcome: 'nextGame', games: { won: 0, lost: 1 }, gamesPerMatch: 3, events: [events[0], { name: 'Air Forces', won: 0, lost: 1 }, events[2]] };
  assert.deepEqual(progressRows(mid).map(r => r.state), ['won', 'playing', 'ahead']);
  assert.deepEqual(endActions('nextGame'), ['nextGame', 'quit']);
  assert.equal(actionLabel('nextGame', mid), 'Next game (2 of up to 3)');
  const lost = { ...mid, completed: 2, outcome: 'failed', events: [events[0], { name: 'Air Forces', won: 0, lost: 2 }, events[2]] };
  assert.deepEqual(progressRows(lost).map(r => r.state), ['won', 'lost', 'ahead']);
  assert.deepEqual(endActions('failed'), ['done']);
  assert.equal(endHeadline({ outcome: 'complete' }), 'Gauntlet complete');
});

test('Forge deck types have labels; an unknown code shows as itself', () => {
  assert.equal(deckTypeLabel('PRECONSTRUCTED_DECK'), 'Preconstructed decks');
  assert.equal(deckTypeLabel('SOMETHING_NEW'), 'SOMETHING_NEW');
});

test('a round Forge gave no name shows its place', async () => {
  const { eventName } = await import('../src/gauntlet/gauntlet.js');
  assert.equal(eventName({ name: '' }, 1), 'Opponent 2');
  assert.equal(progressRows({ round: 0, completed: 0, events: [{ name: '' }] })[0].name, 'Opponent 1');
});

test('a custom gauntlet sends a deck for each opponent, 3 to 50 of them, and says whether it is Commander', () => {
  const s = { ...newGauntletSetup('gauntlet'), deckId: 'test:swarm', mode: 'custom' };
  assert.match(newGauntlet(s, limits).error, /each opponent: 3 to 50/);
  s.opponentDecks = ['test:a', 'test:b', 'test:c'];
  assert.deepEqual(newGauntlet(s, limits), { kind: 'custom', commander: false, deck: 'test:swarm', decks: ['test:a', 'test:b', 'test:c'] });
  const c = { ...newGauntletSetup('commander'), deckId: 'commander:x', mode: 'custom', opponentDecks: ['commander:a', 'commander:b', 'commander:c'] };
  assert.equal(newGauntlet(c, limits).commander, true);
  assert.equal(newGauntlet({ ...c, opponentDecks: Array(51).fill('commander:a') }, limits).error.includes('3 to 50'), true);
});

test('Gauntlet offers quick, custom and contests; Commander Gauntlet quick and custom', () => {
  assert.deepEqual(modesOf('gauntlet').map(m => m.id), ['quick', 'custom', 'contest']);
  assert.deepEqual(modesOf('commander').map(m => m.id), ['quick', 'custom']);
});

test('opponents move earlier and later, and are removed', () => {
  const d = ['a', 'b', 'c'];
  assert.deepEqual(moveOpponent(d, 1, -1), ['b', 'a', 'c']);
  assert.deepEqual(moveOpponent(d, 2, 1), d);
  assert.deepEqual(moveOpponent(d, 0, null), ['b', 'c']);
  assert.deepEqual(d, ['a', 'b', 'c']);
});

test('renaming sends the new name, refuses an empty one and skips the same one', () => {
  const g = { name: 'Quick_1' };
  assert.deepEqual(renameOf(g, '  Burn run '), { name: 'Quick_1', to: 'Burn run' });
  assert.match(renameOf(g, '  ').error, /name/);
  assert.equal(renameOf(g, 'Quick_1'), null);
});
