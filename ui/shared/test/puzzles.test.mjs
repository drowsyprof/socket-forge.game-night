import test from 'node:test';
import assert from 'node:assert/strict';
import { difficultiesOf, filterPuzzles, goalLine, paragraphs, puzzleEndButtons, rarityClass, puzzleArt, goalBadge, splitName } from '../src/puzzles/puzzles.js';

const PUZZLES = [
  { id: 'PS_GRN1', name: 'Possibility Storm - Guilds of Ravnica #1', goal: 'win', goalText: 'Win', turns: 1, difficulty: 'Rare', description: 'Win this turn.', completed: false },
  { id: 'INQ01', name: "Inquest Gamer - Dead Man's Hand #01", goal: 'play', goalText: 'Play the Specified Permanent', turns: 1, difficulty: 'Mythic', description: 'Play Broodstar.', completed: false },
  { id: 'MTGP_01', name: 'MTG Puzzles #01', goal: 'win', goalText: 'Win', turns: 1, difficulty: 'Uncommon', completed: true },
  { id: 'X', name: 'Odd one', goal: 'survive', goalText: 'Survive', turns: 2, difficulty: 'Weird', completed: false },
];

test('difficulties come easiest first, then any Forge has that we do not know', () => {
  assert.deepEqual(difficultiesOf(PUZZLES), ['Uncommon', 'Rare', 'Mythic', 'Weird']);
  assert.deepEqual(difficultiesOf([]), []);
});

test('the list filters by name, description, difficulty and solved', () => {
  assert.deepEqual(filterPuzzles(PUZZLES, { query: 'broodstar' }).map(p => p.id), ['INQ01']);
  assert.deepEqual(filterPuzzles(PUZZLES, { query: 'ravnica' }).map(p => p.id), ['PS_GRN1']);
  assert.deepEqual(filterPuzzles(PUZZLES, { difficulty: 'Uncommon' }).map(p => p.id), ['MTGP_01']);
  assert.deepEqual(filterPuzzles(PUZZLES, { unsolved: true }).map(p => p.id), ['PS_GRN1', 'INQ01', 'X']);
  assert.equal(filterPuzzles(PUZZLES).length, 4);
});

test("the goal line is Forge's goal and turn limit", () => {
  assert.equal(goalLine(PUZZLES[1]), 'Play the Specified Permanent · Turn limit 1');
  assert.equal(goalLine({ goalText: 'Win', turns: 0 }), 'Win');
  assert.equal(goalLine(null), '');
});

test('a description splits into paragraphs at its line breaks', () => {
  assert.deepEqual(paragraphs('One.\nTwo.\n\n'), ['One.', 'Two.']);
  assert.deepEqual(paragraphs(undefined), []);
});

test('a puzzle ends with try again and the puzzle list instead of a new game', () => {
  assert.deepEqual(puzzleEndButtons(['home', 'newGame'], PUZZLES[0]), ['home', 'retry', 'puzzles']);
  assert.deepEqual(puzzleEndButtons(['home', 'newGame'], null), ['home', 'newGame']);
  assert.deepEqual(puzzleEndButtons(['done'], PUZZLES[0]), ['done']);
});

test('a difficulty is coloured as a rarity', () => {
  assert.equal(rarityClass('Mythic'), 'r-mythic');
  assert.equal(rarityClass('Common'), 'r-common');
  assert.equal(rarityClass('Weird'), 'r-none');
  assert.equal(rarityClass(undefined), 'r-none');
});

test("a puzzle's art is the first board card the server sends", () => {
  assert.deepEqual(puzzleArt({ cards: [{ name: 'Justice Strike' }, { name: 'Boros Guildgate', set: 'GRN' }] }), { name: 'Justice Strike' });
  assert.equal(puzzleArt({ cards: [] }), null);
  assert.equal(puzzleArt(PUZZLES[0]), null);
  assert.equal(puzzleArt(null), null);
});

test('goal codes get a short label, and an unknown one plays as win', () => {
  assert.deepEqual(goalBadge('survive'), { label: 'Survive', icon: 'shield' });
  assert.deepEqual(goalBadge('winBeforeOpponentsTurn'), { label: 'Win in time', icon: 'hourglass' });
  assert.deepEqual(goalBadge('somethingNew'), { label: 'Win', icon: 'crown' });
});

test('a name splits into its series and title at the first dash', () => {
  assert.deepEqual(splitName('Possibility Storm - Guilds of Ravnica #03'), { series: 'Possibility Storm', title: 'Guilds of Ravnica #03' });
  assert.deepEqual(splitName('Forge Puzzle Tutorial #02 - Background Count'), { series: 'Forge Puzzle Tutorial #02', title: 'Background Count' });
  assert.deepEqual(splitName('A - B - C'), { series: 'A', title: 'B - C' });
  assert.deepEqual(splitName('Unnamed Puzzle'), { series: '', title: 'Unnamed Puzzle' });
});
