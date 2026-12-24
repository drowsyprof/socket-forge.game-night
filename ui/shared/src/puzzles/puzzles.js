// Forge's puzzles: the list the server sends (puzzles message) and the puzzle a game plays
// (game.puzzle). See docs/Socket Forge's protocol, Puzzles.

/** Forge's difficulties, easiest first, as its puzzle files name them. */
export const DIFFICULTIES = ['Common', 'Uncommon', 'Rare', 'Mythic', 'Special'];

/** The difficulties the list has, in DIFFICULTIES order, then any others by name. */
export function difficultiesOf(puzzles = []) {
  const have = new Set(puzzles.map(p => p.difficulty).filter(Boolean));
  const known = DIFFICULTIES.filter(d => have.has(d));
  const others = [...have].filter(d => !DIFFICULTIES.includes(d)).sort();
  return [...known, ...others];
}

/**
 * The puzzles to show, in the server's order (Forge's: unsolved first, then by name). query matches
 * the name or description; difficulty 'all' or one of them; unsolved hides solved puzzles.
 */
export function filterPuzzles(puzzles = [], { query = '', difficulty = 'all', unsolved = false } = {}) {
  const q = query.trim().toLowerCase();
  return puzzles.filter(p =>
    (difficulty === 'all' || p.difficulty === difficulty)
    && (!unsolved || !p.completed)
    && (!q || p.name.toLowerCase().includes(q) || (p.description ?? '').toLowerCase().includes(q)));
}

/** A puzzle's goal in one line: Forge's goal and its turn limit, as Forge's goal card says them. */
export function goalLine(p) {
  if (!p) return '';
  return p.turns ? `${p.goalText} · Turn limit ${p.turns}` : p.goalText;
}

/** A puzzle's description as paragraphs (the server sends Forge's line breaks as \n). */
export function paragraphs(text) {
  return (text ?? '').split('\n').map(s => s.trim()).filter(Boolean);
}

/**
 * The end screen's buttons for a game (adventure.js endButtons). A puzzle is one fixed game, as in
 * Forge's own win/lose screen: no new game, but try it again or choose another puzzle.
 */
export function puzzleEndButtons(buttons, puzzle) {
  if (!puzzle) return buttons;
  return buttons.flatMap(b => b === 'newGame' ? ['retry', 'puzzles'] : [b]);
}

/** The CSS class for a difficulty's colour, as a card's rarity: r-common … r-special, or r-none. */
export function rarityClass(difficulty) {
  return DIFFICULTIES.includes(difficulty) ? `r-${difficulty.toLowerCase()}` : 'r-none';
}

/**
 * The card a puzzle shows as its art: the first of the board cards the server sends (cards, your hand
 * first), as { name, set } for store.cardImage, or null when the puzzle names none.
 */
export function puzzleArt(p) {
  return p?.cards?.[0] ?? null;
}

/** A goal code (protocol: goal) as a short label and an icon name for a tile; Forge's goalText says it in full. */
const GOALS = {
  win: ['Win', 'crown'],
  survive: ['Survive', 'shield'],
  destroy: ['Destroy', 'skull'],
  play: ['Play', 'card'],
  control: ['Take control', 'hand'],
  winBeforeOpponentsTurn: ['Win in time', 'hourglass'],
};
export function goalBadge(goal) {
  const [label, icon] = GOALS[goal] ?? GOALS.win;
  return { label, icon };
}

/**
 * A puzzle's name split at its first " - ": the series it comes from ("Possibility Storm") and the
 * puzzle's own title. A name without one is all title.
 */
export function splitName(name = '') {
  const i = name.indexOf(' - ');
  if (i <= 0) return { series: '', title: name };
  return { series: name.slice(0, i).trim(), title: name.slice(i + 3).trim() };
}
