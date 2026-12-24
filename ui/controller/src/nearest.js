// Where a direction leads from where the focus is, by geometry. Boxes are { left, top, right, bottom },
// as getBoundingClientRect gives them.

const middle = b => ({ x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 });
/** The distance between two spans, 0 where they overlap. */
const gap = (a0, a1, b0, b1) => Math.max(0, b0 - a1, a0 - b1);

/** Whether two spans are mostly the same one: over half of the shorter is in both. */
const beside = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0) > Math.min(a1 - a0, b1 - b0) / 2;

/** How far apart two boxes' middles are. */
export const distance = (a, b) => Math.hypot(middle(a).x - middle(b).x, middle(a).y - middle(b).y);

/**
 * The index of the box that is nearest to `from` in a direction, or -1. Being off to the side counts
 * double, so that a box in line wins over a slightly nearer one that isn't.
 */
export function nearest(from, boxes, direction) {
  const f = middle(from);
  const sideways = direction === 'left' || direction === 'right';
  let best = -1, least = Infinity;
  boxes.forEach((b, i) => {
    const m = middle(b);
    const ahead = { right: m.x - f.x, left: f.x - m.x, down: m.y - f.y, up: f.y - m.y }[direction];
    // What is above or below isn't to the left, though its middle may be.
    if (ahead <= 1 || (sideways ? beside(from.left, from.right, b.left, b.right) : beside(from.top, from.bottom, b.top, b.bottom))) return;
    const along = Math.max(0, { right: b.left - from.right, left: from.left - b.right, down: b.top - from.bottom, up: from.top - b.bottom }[direction]);
    const aside = sideways ? gap(from.top, from.bottom, b.top, b.bottom) : gap(from.left, from.right, b.left, b.right);
    // The middles decide between boxes that are as near, such as the cards of a row.
    const score = along + aside * 2 + ahead * 0.001 + (sideways ? Math.abs(m.y - f.y) : Math.abs(m.x - f.x)) * 0.01;
    if (score < least) { least = score; best = i; }
  });
  return best;
}

/**
 * The same on a board of rows: left and right go along the focus's row, up and down to the next row, to
 * its box that is nearest across. `rows` are lists of boxes, and `at` is [row, box]. Returns the new
 * [row, box], or null where the rows end.
 */
export function alongRows(rows, at, direction) {
  const [row, box] = at;
  const from = middle(rows[row][box]);
  if (direction === 'left' || direction === 'right') {
    const order = rows[row].map((b, i) => i).sort((a, b) => middle(rows[row][a]).x - middle(rows[row][b]).x);
    const to = order[order.indexOf(box) + (direction === 'right' ? 1 : -1)];
    return to === undefined ? null : [row, to];
  }
  let best = null, least = Infinity;
  rows.forEach((boxes, i) => {
    if (i === row || !boxes.length) return;
    const y = boxes.reduce((sum, b) => sum + middle(b).y, 0) / boxes.length;
    if (direction === 'up' ? y >= from.y - 4 : y <= from.y + 4) return;
    const across = gap(from.x, from.x, Math.min(...boxes.map(b => b.left)), Math.max(...boxes.map(b => b.right)));
    const score = Math.abs(y - from.y) + across * 1.2;
    if (score < least) { least = score; best = i; }
  });
  if (best === null) return null;
  const offsets = rows[best].map(b => Math.abs(middle(b).x - from.x));
  return [best, offsets.indexOf(Math.min(...offsets))];
}
