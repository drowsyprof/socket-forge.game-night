// Exiled cards that wait to be played or to come back (suspended, foretold, plotted, on an adventure,
// playable from exile). The server says why in each card's `exiledFor` (Socket Forge's protocol, Card). We show
// them beside their owner's battlefield, as other clients do, as well as in the exile pile.

const LABELS = {
  suspend: 'Suspended',
  adventure: 'On an adventure',
  foretold: 'Foretold',
  plotted: 'Plotted',
  warp: 'Warped',
  playable: 'May play',
};

/** A player's exiled cards that wait there, in the order of the exile pile. */
export function waitingInExile(player) {
  return (player?.zones?.Exile ?? []).filter(c => c.exiledFor);
}

/** The time counters on a card, 0 when it has none. Forge names them "Time". */
export function timeCounters(card) {
  const counters = card?.counters ?? {};
  const key = Object.keys(counters).find(k => /^time$/i.test(k));
  return key ? counters[key] : 0;
}

/** The words under a waiting card: why it waits, and for a suspended card how many turns are left. */
export function waitingLabel(card) {
  const why = LABELS[card?.exiledFor] ?? 'Exiled';
  if (card?.exiledFor !== 'suspend') return why;
  const n = timeCounters(card);
  return n ? `${why} · ${n}` : why;
}


/** How many waiting cards a row holds before they shrink (style.css .waiting: about half a card each). */
export const ROOMY = 4;

/** Cards in each row: up to ROOMY, in one row and then two; past two full rows, half of them each, so they shrink to fit two rows. */
export function perRow(n) {
  return Math.max(ROOMY, Math.ceil(n / 2));
}

/** True when the two rows are full and the cards shrink: their labels go (the label stays on hover). */
export function crowded(n) {
  return n > 2 * ROOMY;
}
