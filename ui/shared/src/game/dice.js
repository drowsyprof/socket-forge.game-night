// Dice rolls on the match screen: the server's `dice` messages, shown one roll at a time.
// The server sends a roll as it happens (Forge's GameEventRollDice, or the planar die); Forge's own
// text of the result follows as a toast.

export const MAX_QUEUE = 4;   // rolls waiting beyond this are dropped, as Forge's DiceOverlay does
export const MAX_DICE = 6;    // dice drawn at once; the rest are counted

/** Adds a roll to the waiting rolls, dropping it when too many are waiting. */
export function enqueue(queue, m) {
  if (queue.length >= MAX_QUEUE) return queue;
  const planar = m.planar ?? null;
  const results = planar ? [] : (m.results ?? []).filter(Number.isInteger);
  if (!planar && !results.length) return queue;
  return [...queue, { sides: m.sides ?? 6, results, planar, player: m.player ?? null }];
}

/** The outline a die of this many sides is drawn with. */
export function shape(sides) {
  if (sides <= 4) return 'd4';
  if (sides <= 6) return 'd6';
  if (sides <= 8) return 'd8';
  if (sides <= 10) return 'd10';
  if (sides <= 12) return 'd12';
  return 'd20';
}

// SVG polygons in a 100 × 100 box.
const POINTS = {
  d4: '50,6 95,88 5,88',
  d6: '12,12 88,12 88,88 12,88',
  d8: '50,4 94,50 50,96 6,50',
  d10: '50,4 94,40 80,92 20,92 6,40',
  d12: '50,4 91,30 91,70 50,96 9,70 9,30',
  d20: '50,3 93,27 93,73 50,97 7,73 7,27',
};
export function points(sides) { return POINTS[shape(sides)]; }

/** The planar die's faces. */
export const PLANAR = {
  planeswalk: { label: 'Planeswalk', glyph: '⟁' },
  chaos: { label: 'Chaos', glyph: '✺' },
  blank: { label: 'Blank', glyph: '' },
};

/** What a die shows mid-tumble. */
export function tumbleFace(roll, rand = Math.random) {
  if (roll.planar) {
    const faces = Object.keys(PLANAR);
    return faces[Math.floor(rand() * faces.length)];
  }
  return 1 + Math.floor(rand() * roll.sides);
}

/** The dice to draw, and how many more were rolled than are drawn. */
export function shown(roll) {
  if (roll.planar) return { dice: [roll.planar], more: 0 };
  return { dice: roll.results.slice(0, MAX_DICE), more: Math.max(0, roll.results.length - MAX_DICE) };
}

/** "You rolled 2d6", "Ana rolled a d20", "Ana rolled the planar die". */
export function rollCaption(roll, players = [], meId = null) {
  const p = roll.player == null ? null : players.find(x => x.id === roll.player);
  const who = roll.player != null && roll.player === meId ? 'You' : p?.name ?? 'Someone';
  if (roll.planar) return `${who} rolled the planar die`;
  const n = roll.results.length;
  return `${who} rolled ${n === 1 ? 'a ' : n}d${roll.sides}`;
}

/** The planar die's face once it lands. Numbered dice show no total: the server sends them as
 * rolled, before any are ignored or changed (Barbarian Class), and Forge's toast gives the result. */
export function rollTotal(roll) {
  return roll.planar ? PLANAR[roll.planar]?.label ?? roll.planar : '';
}
