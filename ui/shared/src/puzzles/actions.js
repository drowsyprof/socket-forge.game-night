// Forge's puzzles: the list, and playing one.
import { store } from '../store.js';
import { attempt, on } from '../connection.js';
import { tryGame } from '../game/match.js';

export function openPuzzles() {
  store.screen = 'puzzles';
  if (!store.puzzles) attempt('listPuzzles');
}

export const startPuzzle = id => tryGame('startPuzzle', { puzzle: id }, { screen: 'puzzles', label: 'Back to the puzzles' });

on('puzzles', m => { store.puzzles = m.puzzles ?? []; });
