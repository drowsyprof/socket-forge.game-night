// Card motion for the match screen, using FLIP (First, Last, Invert, Play).
//
// The server sends a whole new state on every change, and Vue redraws cards wherever they now
// belong, often in a different component (hand to stack to battlefield to combat lane). Before
// each redraw we record where every card is on screen; afterwards we animate each card from its
// old place to its new one. Cards that appear fly in from their owner's library or hand count;
// cards that leave fly to the pile they went to and fade.
//
// Elements: cards carry data-card="<id>"; piles and counts carry data-pile="<playerId>:<Zone>".

import { unturn } from './layout.js';

const BASE_MOVE_MS = 320, BASE_FLY_MS = 420;
let scale = 1;

/** How long cards take to move, by the "Card movement" setting: 1 normal, more is slower. */
export function setMotionScale(k) { scale = k > 0 ? k : 1; }
export const moveMs = () => BASE_MOVE_MS * scale;
const flyMs = () => BASE_FLY_MS * scale;
const EASE = 'cubic-bezier(.2,.8,.2,1)';

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The first element for each card id inside the table and the stack, skipping dialogs. */
function cardElements(root) {
  const map = new Map();
  for (const el of root.querySelectorAll('[data-card]')) {
    if (el.closest('.veil, .modal, .drawer')) continue;
    const id = +el.dataset.card;
    if (!map.has(id)) map.set(id, el);
  }
  return map;
}

/** Call before the DOM updates: remembers each card's rectangle and a copy of its element. */
export function capture(root) {
  const snap = new Map();
  if (!root || reduced()) return snap;
  for (const [id, el] of cardElements(root)) {
    const r = el.getBoundingClientRect();
    if (r.width && r.height) snap.set(id, { rect: r, el });
  }
  return snap;
}

function pileRect(root, ref) {
  const el = root.querySelector(`[data-pile="${ref}"]`);
  const r = el?.getBoundingClientRect();
  return r && r.width ? r : null;
}

/** Where a card that is no longer drawn went: its pile, or its owner's hand or library count. */
function destination(root, card, previous) {
  if (!card) return previous ? pileRect(root, `${previous.controller}:Library`) : null;
  const owner = card.controller;
  if (card.zone === 'Graveyard' || card.zone === 'Exile' || card.zone === 'Command') return pileRect(root, `${owner}:${card.zone}`);
  if (card.zone === 'Hand') return pileRect(root, `${owner}:Hand`);
  return pileRect(root, `${owner}:Library`);
}

function fromRect(el, from) {
  const to = el.getBoundingClientRect();
  if (!to.width || !to.height) return null;
  const dx = (from.left + from.width / 2) - (to.left + to.width / 2);
  const dy = (from.top + from.height / 2) - (to.top + to.height / 2);
  // A card on a board turned to face the middle (SeatBoard.vue) moves in that board's frame, and its
  // rectangle on screen is turned too, so compare long sides.
  const turn = +(el.closest('[data-turn]')?.dataset.turn || 0);
  if (turn) {
    const s = Math.max(0.2, Math.min(4, Math.max(from.width, from.height) / Math.max(to.width, to.height)));
    return { ...unturn(dx, dy, turn), s };
  }
  const s = Math.max(0.2, Math.min(4, from.width / to.width));
  return { dx, dy, s };
}

function animateFrom(el, delta, extra = {}) {
  const base = getComputedStyle(el).transform;
  const end = base === 'none' ? 'none' : base;
  const start = `translate(${delta.dx}px, ${delta.dy}px) scale(${delta.s}) ${base === 'none' ? '' : base}`;
  el.animate([{ transform: start, opacity: extra.fromOpacity ?? 1 }, { transform: end, opacity: 1 }],
    { duration: extra.duration ?? moveMs(), easing: EASE });
}

/** A copy of a card that left the board, flown to where it went, then removed. */
function flyGhost(snapEntry, to, layer) {
  const { rect, el } = snapEntry;
  const ghost = el.cloneNode(true);
  ghost.classList.remove('valid', 'chosen', 'actionable');
  Object.assign(ghost.style, {
    position: 'fixed', left: rect.left + 'px', top: rect.top + 'px', width: rect.width + 'px', height: rect.height + 'px',
    margin: '0', zIndex: 60, pointerEvents: 'none', transform: 'none',
  });
  layer.appendChild(ghost);
  const dx = (to.left + to.width / 2) - (rect.left + rect.width / 2);
  const dy = (to.top + to.height / 2) - (rect.top + rect.height / 2);
  const s = Math.max(0.15, to.width / rect.width);
  ghost.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) scale(${s})`, opacity: 0.15 }],
    { duration: flyMs(), easing: EASE }).onfinish = () => ghost.remove();
}

/**
 * Call after the DOM updates.
 * @param root the match screen element
 * @param snap what capture() returned before the update
 * @param before the previous game state's cards by id (including hidden ones)
 * @param after the new game state's cards by id
 */
export function play(root, snap, before, after) {
  if (!root || reduced() || !snap) return;
  const now = cardElements(root);
  for (const [id, el] of now) {
    const old = snap.get(id);
    if (old) {
      const d = fromRect(el, old.rect);
      if (d && (Math.abs(d.dx) > 2 || Math.abs(d.dy) > 2 || Math.abs(d.s - 1) > 0.02)) animateFrom(el, d);
      continue;
    }
    // A card that wasn't drawn before: fly it in from its owner's library, or hand if it was in one.
    const card = after.get(id);
    if (!card || !before.size) continue;
    const prev = before.get(id);
    const from = pileRect(root, `${card.controller}:${prev?.zone === 'Hand' ? 'Hand' : prev?.zone === 'Graveyard' ? 'Graveyard' : prev?.zone === 'Exile' ? 'Exile' : 'Library'}`);
    if (!from) continue;
    const d = fromRect(el, from);
    if (d) animateFrom(el, d, { fromOpacity: 0.2, duration: flyMs() });
  }
  // Cards that were drawn before and aren't now: fly a copy to where they went.
  for (const [id, entry] of snap) {
    if (now.has(id)) continue;
    const to = destination(root, after.get(id) ?? null, before.get(id));
    if (to) flyGhost(entry, to, document.body);
  }
}
