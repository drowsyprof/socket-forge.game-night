// Sizes for the opponents' boards when every board is shown side by side.
//
// With two opponents each board keeps the wide layout: portrait on top, piles to the right and the
// commander card beside the portrait. From three opponents up (four or more players) the columns are
// too narrow for that, so each opponent gets a compact column stacked top to bottom: portrait,
// name, hand, piles, lands, other permanents. The card height for those columns is worked out here
// from the space the columns have.

/** Whether the opponents' boards use the compact stacked columns. */
export function compactOpponents(opponents) {
  return opponents >= 3;
}

// A compact column's height, in card heights (c) plus fixed pixels:
//   portrait .62c and the life badge under it .16c
//   name line 18px
//   hand as card backs .34c
//   piles .68c and their labels 14px
//   lands .44c, other permanents .82c
//   gaps and padding about 30px
const PER_CARD = 0.62 + 0.16 + 0.34 + 0.68 + 0.44 + 0.82;
const FIXED = 18 + 14 + 30;
// Across, the widest rows are the portrait with its phase markers either side, and the four piles.
// Piles are .5c wide; the gap between them keeps their labels ("GRAVEYARD") from touching when the
// piles are narrower than the labels.
const PILES = 4, LABEL = 52, MIN_GAP = 16;
export const pileGap = c => Math.max(MIN_GAP, LABEL - 0.5 * c);
const pilesWidth = c => PILES * 0.5 * c + (PILES - 1) * pileGap(c);
const MARKS = 2 * 60 + 2 * 6;   // six markers on each side and the gaps beside the face
export const MIN_CARD = 34, MAX_CARD = 130;

/**
 * The card height (px) for one compact column `width` × `height` px.
 * Fits the stack to the height, the piles row and the portrait row to the width, then clamps.
 */
export function compactCardHeight(width, height) {
  if (!(width > 0) || !(height > 0)) return MIN_CARD;
  const byHeight = (height - FIXED) / PER_CARD;
  const byPortrait = (width - 12 - MARKS) / 0.62;
  let c = Math.min(byHeight, byPortrait, MAX_CARD);
  // The piles' width grows with c, but not in a straight line (pileGap), so step down until they fit.
  while (c > MIN_CARD && pilesWidth(c) > width - 12) c -= 1;
  return Math.floor(Math.max(MIN_CARD, c));
}

/** The card height for each of `opponents` compact columns sharing an area `width` × `height`. */
export function opponentCardHeight(opponents, width, height) {
  return compactCardHeight(width / Math.max(1, opponents), height);
}

/** The commander a compact portrait shows when hovered: the first of the player's that can be seen. */
export function hoverCommander(player, cardsById) {
  for (const id of player?.commanders ?? []) {
    const c = cardsById.get(id);
    if (c && !c.hidden) return c;
  }
  return null;
}

// A battlefield's own card height, so its rows fit its width instead of running off the edge or
// under the piles: the front row holds `front` tiles (1c wide, 8px apart), the back row `lands`
// land strips (.95c wide, 6px apart), and the piles beside them take .5c each, 10px apart, plus
// the field's padding and the gap between rows and piles. Never larger than `base`, the height the
// window gives every card.
const FIELD_PAD = 20 + 10, PILE_GAP = 10, TILE_GAP = 8, LAND_GAP = 6;

/**
 * The card height (px) for a battlefield `width` px wide; `base` when everything fits.
 * `skip`: px of the lands row left clear for your portrait (landsGap).
 */
export function fieldCardHeight({ base, width, front = 0, lands = 0, piles = 0, skip = 0 }) {
  if (!(width > 0) || !(base > 0)) return base;
  const room = width - FIELD_PAD - Math.max(0, piles - 1) * PILE_GAP;
  const fits = [base];
  if (front > 0) fits.push((room - (front - 1) * TILE_GAP) / (front + 0.5 * piles));
  if (lands > 0) fits.push((room - skip - (lands - 1) * LAND_GAP) / (0.95 * lands + 0.5 * piles));
  return Math.floor(Math.max(MIN_CARD, Math.min(...fits)));
}

// Your portrait sits across your lands row, with your commanders in the command zone beside it,
// so the row leaves a gap there: lands fill the room left of it, then go on right of it, and the
// floating mana follows the last land (Battlefield.vue). Rectangles are the page's (getBoundingClientRect).

/**
 * The gap in the lands row `row` for the portrait group `portrait`: `left`, the room before it,
 * and `right`, where the room after it starts, in px from the row's left edge. Null when the
 * portrait doesn't cross the row. `pad` is kept clear on each side.
 */
export function landsGap(row, portrait, pad = 10) {
  if (!row || !portrait) return null;
  if (portrait.bottom <= row.top || portrait.top >= row.bottom) return null;
  if (portrait.right <= row.left || portrait.left >= row.right) return null;
  const left = Math.max(0, Math.round(portrait.left - row.left - pad));
  const right = Math.min(Math.round(row.right - row.left), Math.round(portrait.right - row.left + pad));
  return { left, right };
}

/**
 * Whether the lands row has room after the portrait gap: `after` px past it (the row's width less
 * the gap's right edge; landsGap stops the gap at the row's end). Under half a land (`landWidth`)
 * there is none, and every land goes before the gap, shrunk to fit there. Otherwise the lands that
 * don't fit before it go after it, which would run under the piles.
 * Returns `skip`, the px of the row the lands can't use (for fieldCardHeight), and `allBefore`.
 */
export function gapRoom(gap, after, landWidth) {
  if (!gap) return { skip: 0, allBefore: false };
  if (after < landWidth / 2) return { skip: gap.right - gap.left + Math.max(0, after), allBefore: true };
  return { skip: gap.right - gap.left, allBefore: false };
}

/** How many of `n` items, each `width` px wide and `gap` px apart, fit in `room` px. */
export function fitsIn(n, room, width, gap) {
  if (!(width > 0)) return n;
  return Math.max(0, Math.min(n, Math.floor((room + gap) / (width + gap))));
}

// ---------- Table layouts ----------
// Which boards go where depends on the table's shape: whether you have teammates, and in a
// four-player free-for-all, where the three opponents sit. Each shape offers a few layouts, picked
// in the game's menu (or with V) and remembered per shape (settings.layouts). Every layout shows
// every board at once; none hides a board behind a click.
//
//   sides  Teammates sit beside you, each board turned a quarter so its owner's edge faces out.
//          One or two teammates sit below the enemy row; from three, the strips run the full height
//          and hold two boards each, taking some width from the top row.
//   column One narrow column at the left, the full height, with each teammate's board upright.
//   top    Everyone else shares the top row, grouped by team with a divider between teams.
//   table  A four-player free-for-all as people sit: the opponent on your left and the one on
//          your right turned to face the middle, the third across the top.

/** Each shape's layouts, as [id, label], in the menu's order. */
export const LAYOUTS = {
  teams: [['sides', 'Sides'], ['column', 'Ally column'], ['top', 'Top row with teams']],
  four: [['top', 'Top row'], ['table', 'Table']],
};
/** The layout a shape opens in until the player picks another. */
export const DEFAULT_LAYOUT = { teams: 'sides', four: 'top' };

/** The table's shape for `mates` teammates and `opps` opponents: 'teams', 'four', or null for one layout only. */
export function tableShape(mates, opps) {
  if (mates > 0) return 'teams';
  if (opps === 3) return 'four';
  return null;
}

/** The layout to use for `shape`: the one saved for it if that is one of the shape's, else the default. */
export function chosenLayout(shape, saved) {
  if (!shape) return 'top';
  const want = saved?.[shape];
  return LAYOUTS[shape].some(([id]) => id === want) ? want : DEFAULT_LAYOUT[shape];
}

/** The layout after `current` for `shape`, for the V key. */
export function nextLayout(shape, current) {
  const list = LAYOUTS[shape];
  if (!list) return current;
  const i = list.findIndex(([id]) => id === current);
  return list[(i + 1) % list.length][0];
}

/**
 * The other players in the order they sit after `meId`, going round the table from the player
 * after you: the next player sits on your left. Players are in seat order.
 */
export function seatOrder(players, meId) {
  const i = players.findIndex(p => p.id === meId);
  if (i < 0) return players.slice();
  return [...players.slice(i + 1), ...players.slice(0, i)];
}

/** Opponents grouped into their teams, in order: two opponents are on one team when neither is the other's opponent. */
export function opponentTeams(opps) {
  const teams = [];
  for (const p of opps) {
    const team = teams.find(t => t.every(q => !(q.opponents ?? []).includes(p.id) && !(p.opponents ?? []).includes(q.id)));
    if (team) team.push(p); else teams.push([p]);
  }
  return teams;
}

// Enemy teams' colors after the first.
const ENEMY = ['enemy', 'enemy2', 'enemy3', 'enemy4', 'enemy5'];

/**
 * Where each board goes. `mates` and `oppTeams` are in seat order (seatOrder, opponentTeams).
 * Returns
 *   top:   the top row's groups, each { team, players }, team being 'ally', 'enemy', 'enemy2'…
 *   teams: whether the top row shows its groups (labels, divider, colors)
 *   left, right: the boards in the side strips, top to bottom, each { player, team }
 *   leftFull, rightFull: whether that strip runs the full height (else it starts below the top row)
 *   turned: whether the strips' boards are turned to face the middle (else upright)
 */
export function arrange(layout, mates, oppTeams) {
  const solo = oppTeams.every(t => t.length === 1);
  const enemyGroups = !mates.length && solo
    ? [{ team: 'enemy', players: oppTeams.flat() }]
    : oppTeams.map((players, i) => ({ team: ENEMY[Math.min(i, ENEMY.length - 1)], players }));
  const out = { top: enemyGroups, teams: enemyGroups.length > 1, left: [], right: [], leftFull: false, rightFull: false, turned: false };
  const ally = p => ({ player: p, team: 'ally' });
  if (layout === 'sides' && mates.length) {
    const n = mates.length;
    const leftN = n >= 3 ? 2 : 1;
    out.left = mates.slice(0, leftN).map(ally);
    out.right = mates.slice(leftN).map(ally);
    out.leftFull = n >= 3;
    out.rightFull = n >= 4;
    out.turned = true;
  } else if (layout === 'column' && mates.length) {
    out.left = mates.map(ally);
    out.leftFull = true;
  } else if (layout === 'table' && !mates.length && oppTeams.flat().length === 3) {
    const [l, across, r] = oppTeams.flat();
    out.left = [{ player: l, team: 'enemy' }];
    out.right = [{ player: r, team: 'enemy' }];
    out.top = [{ team: 'enemy', players: [across] }];
    out.teams = false;
    out.leftFull = out.rightFull = true;
    out.turned = true;
  } else if (mates.length) {
    out.top = [{ team: 'ally', players: mates }, ...enemyGroups];
    out.teams = true;
  }
  return out;
}

// A board in a side strip is drawn upright in a box `width` × `height` (already swapped when it is
// turned): its permanents (.82c) and lands (.44c), its portrait row (.62c and the life badge .16c),
// its name line and padding (about 44px).
const SEAT_PER_CARD = 0.82 + 0.44 + 0.62 + 0.16, SEAT_FIXED = 44;

/** The card height (px) for a strip's board `width` × `height`, never above `base`, the main board's. */
export function seatCardHeight(width, height, base) {
  if (!(width > 0) || !(height > 0)) return MIN_CARD;
  const byHeight = (height - SEAT_FIXED) / SEAT_PER_CARD;
  return Math.floor(Math.max(MIN_CARD, Math.min(byHeight, base || MAX_CARD)));
}

/**
 * A screen distance (dx, dy) in the frame of a board turned `deg` degrees clockwise, so a card on
 * that board that slides by it moves the right way on screen (motion.js). Boards turn by 90 or 270.
 */
export function unturn(dx, dy, deg) {
  const a = -deg * Math.PI / 180;
  const x = dx * Math.cos(a) - dy * Math.sin(a), y = dx * Math.sin(a) + dy * Math.cos(a);
  return { dx: Math.round(x * 100) / 100 || 0, dy: Math.round(y * 100) / 100 || 0 };
}
