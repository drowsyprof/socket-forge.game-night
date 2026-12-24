// The DOM side of gestures.js: one press at a time on anything with data-card. A tap zooms the
// card; a held card lifts and follows the finger, and letting go drops it on what is under it.
import { reactive, onMounted, onBeforeUnmount } from 'vue';
import { pressStep, HOLD_MS } from './gestures.js';

/**
 * The click a touch sends after its pointerup reaches whatever is under the finger then: a sheet
 * the tap just opened (the card's zoom). A click on such a sheet this soon after it opened is that
 * click, not a tap of its own, and doesn't close it.
 */
export const GHOST_CLICK_MS = 450;
export const isGhostClick = (openedAt, now) => openedAt != null && now - openedAt < GHOST_CLICK_MS;

/** What a point on the screen is, for a drop: a card, a player, a stack item, the hand or the table. */
export function dropRefAt(x, y, doc = document) {
  const el = doc.elementFromPoint(x, y);
  const hit = el?.closest('[data-stack], [data-avatar], [data-card], [data-drop]');
  if (!hit) return null;
  if (hit.dataset.stack != null) return { kind: 'stack', id: +hit.dataset.stack };
  if (hit.dataset.avatar != null) return { kind: 'player', id: +hit.dataset.avatar };
  if (hit.dataset.card != null) return { kind: 'card', id: +hit.dataset.card };
  return { kind: hit.dataset.drop };
}

/**
 * useLift({ tap(id), drop(id, onto), canLift(id) }) → reactive { id, x, y, over } for the ghost.
 * Bind `down` to pointerdown on the match screen.
 */
export function useLift({ tap, drop, canLift = () => true }) {
  const lift = reactive({ id: null, x: 0, y: 0, over: null });
  let state = null, id = null, timer = 0;
  const now = () => performance.now();
  function step(e) {
    state = pressStep(state, e, id != null && canLift(id));
    if (state.phase === 'lifted' && lift.id == null) {
      lift.id = id;
      navigator.vibrate?.(12);
    }
    if (lift.id != null) {
      lift.x = state.x; lift.y = state.y;
      lift.over = dropRefAt(state.x, state.y);
    }
    if (['tap', 'drop', 'none'].includes(state.phase)) finish();
  }
  function finish() {
    clearTimeout(timer);
    const { phase, x, y } = state;
    const card = id;
    const lifted = lift.id != null;
    lift.id = null; lift.over = null; state = null; id = null;
    if (phase === 'tap') tap(card);
    else if (phase === 'drop' && lifted) drop(card, dropRefAt(x, y));
  }
  function down(e) {
    if (e.button > 0 || state) return;
    const el = e.target.closest('[data-card]');
    if (!el || el.closest('[data-nolift]')) return;
    id = +el.dataset.card;
    step({ type: 'down', x: e.clientX, y: e.clientY, t: now() });
    // The hold lifts the card even if the finger never moves.
    timer = setTimeout(() => { if (state?.phase === 'pressing') step({ type: 'move', x: state.x, y: state.y, t: now() }); }, HOLD_MS + 5);
  }
  function move(e) { if (state) step({ type: 'move', x: e.clientX, y: e.clientY, t: now() }); }
  function up(e) {
    if (!state) return;
    step({ type: 'up', x: e.clientX, y: e.clientY, t: now() });
  }
  function cancel() { if (state) step({ type: 'cancel', t: now() }); }
  // While a card is lifted the page must not scroll under it, and the long press must not open
  // the browser's own menu.
  function touchmove(e) { if (lift.id != null) e.preventDefault(); }
  function contextmenu(e) { if (e.target.closest?.('[data-card]')) e.preventDefault(); }
  onMounted(() => {
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    document.addEventListener('touchmove', touchmove, { passive: false });
    document.addEventListener('contextmenu', contextmenu);
  });
  onBeforeUnmount(() => {
    clearTimeout(timer);
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', cancel);
    document.removeEventListener('touchmove', touchmove);
    document.removeEventListener('contextmenu', contextmenu);
  });
  return { lift, down };
}
