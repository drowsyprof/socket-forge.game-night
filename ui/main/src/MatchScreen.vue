<script setup>
import { alwaysPass, attackWithEverything, clickStackItem, undo, clickCard as seatClickCard, concede } from '../../shared/src/game/seatActions.js';
import BangRole from '../../shared/src/modes/BangRole.vue';
import ChatPanel from '../../shared/src/chat/ChatPanel.vue';
import ChatBubbles from '../../shared/src/chat/ChatBubbles.vue';
import { unread } from '../../shared/src/chat/chat.js';
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue';
import { store, toast } from '../../shared/src/store.js';
import { press, onBeforeState, playSeat, endGame } from '../../shared/src/game/match.js';
import { leads } from '../../shared/src/lobby/lobbies.js';
import { savePersonal, saveSettings } from '../../shared/src/app/actions.js';
import { fullImage } from '../../shared/src/cards/images.js';
import { DEFAULT_STOPS } from '../../shared/src/app/settings.js';
import { goalLine, paragraphs } from '../../shared/src/puzzles/puzzles.js';
import { game, me, opponents, teammates, players, cardsById, selecting, input, targetSet, blockPick, blockOn } from '../../shared/src/game/game.js';
import Portrait from '../../shared/src/game/Portrait.vue';
import AbilityCard from '../../shared/src/cards/AbilityCard.vue';
import CardZoom from '../../shared/src/cards/CardZoom.vue';
import Battlefield from '../../shared/src/game/Battlefield.vue';
import SeatBoard from '../../shared/src/game/SeatBoard.vue';
import CardTile from '../../shared/src/cards/CardTile.vue';
import DrawnCard from '../../shared/src/cards/DrawnCard.vue';
import PassButton from '../../shared/src/game/PassButton.vue';
import GameEnd from '../../shared/src/game/GameEnd.vue';
import GamePlayers from '../../shared/src/lobby/GamePlayers.vue';
import SceneChoice from '../../shared/src/lobby/SceneChoice.vue';
import ModeNotes from '../../shared/src/modes/ModeNotes.vue';
import { bangOf } from '../../shared/src/modes/bang.js';
import DiceRoll from '../../shared/src/game/DiceRoll.vue';
import { backdrop } from '../../shared/src/game/scene.js';
import HandBacks from '../../shared/src/game/HandBacks.vue';
import { rulesCards } from '../../shared/src/lobby/variants.js';
import { passNow, pauseAutopass, holdPriority, passTurn } from '../../shared/src/game/priority.js';
import { autoYieldControl } from '../../shared/src/game/yields.js';
import { keyAction, CONTROLS } from '../../shared/src/game/controls.js';
import { capture, play, moveMs, setMotionScale } from '../../shared/src/game/motion.js';
import { diff } from '../../shared/src/game/events.js';
import { laneFit } from '../../shared/src/game/combat.js';
import { attachmentsByHost } from '../../shared/src/game/grouping.js';
import { sfx } from '../../shared/src/app/sound.js';
import { canLeave } from '../../shared/src/adventure/adventure.js';
import { compactOpponents, opponentCardHeight, hoverCommander, LAYOUTS, tableShape, chosenLayout, nextLayout, seatOrder, opponentTeams, arrange } from '../../shared/src/game/layout.js';
import { watching, mySeat, waitingFor as seatsToJoin, programLabel } from '../../shared/src/game/seats.js';
import { castingCard, aiming, caption, arcPath, stackFan, reminders as remindersFor, tipSide, keepLabel, keepNote, lookUnder } from '../../shared/src/game/matchView.js';

// ---------- Seats ----------
const watchingSeat = computed(() => watching(store.table, playSeat()));
const seatName = computed(() => mySeat(store.table, playSeat())?.name ?? 'the game');
const waiting = computed(() => seatsToJoin(store.table, playSeat()));
const kindOf = p => (p.ai ? 'Forge AI' : programLabel(store.table, p));
const bang = computed(() => bangOf(store.mode.notes));
const picture = computed(() => backdrop());
// Who can end the game for everyone: the lobby's leader, or the admin in a game of their own.
const runs = computed(() => canLeave(store.welcome) && (store.lobby ? leads() : !!store.welcome?.admin));

const tableEl = ref(null);
const oppsEl = ref(null);
const laneEl = ref(null);
const boardCh = ref(96);     // the board's card height, set by fit()
const laneW = ref(0);
const matchEl = ref(null);
const svg = ref('');
const drawer = ref(false);
// The table's chat (ChatPanel), and its unread lines while it is closed.
const chatOpen = ref(false);
const chatUnread = computed(() => chatOpen.value ? 0 : unread(store.chat, store.chatSeenId, store.player));
// The chat and the game log open in the same place: one at a time.
watch(chatOpen, open => { if (open) drawer.value = false; });
watch(drawer, open => { if (open) chatOpen.value = false; });
// The panel with a player's rules cards (the Horde's), opened from the chip by their portrait: { player }.
const rulesPanel = ref(null);
const rulesPlayer = computed(() => rulesPanel.value && players.value.find(p => p.id === rulesPanel.value.player));
const rulesShown = computed(() => rulesCards(rulesPlayer.value));
function openRules(player) { rulesPanel.value = rulesPanel.value?.player === player.id ? null : { player: player.id }; }
const stackBig = ref(false);
const modal = ref(null);      // { type: 'zone' | 'zoom' | 'hotkeys' | 'menu' | 'concede', ... }
const banner = ref(null);
const hovered = ref(null);
const hideEnd = ref(false);
const peekBoard = ref(false);

// ---------- Layout ----------
function fit() {
  const h = tableEl.value?.clientHeight || window.innerHeight;
  // Each battlefield holds a row of tiles (0.82 card) and a row of land strips (0.44); the lane and
  // the visible part of the hand take about one card each; portraits overlap the edges.
  const ch = Math.max(46, Math.min(170, (h - 60) / 5.4));
  document.documentElement.style.setProperty('--ch', ch + 'px');
  boardCh.value = ch;
  document.documentElement.style.setProperty('--chs', ch * 0.6 + 'px');
  document.documentElement.style.setProperty('--hover', store.settings.hover);
  // Card positions changed, so the attack and target arrows must be redrawn.
  nextTick(() => requestAnimationFrame(drawArrows));
}
// ---------- Table layout ----------
// Where every other player's board goes (layout.js arrange): the top row, side by side, and in some
// layouts a strip at either side. The layout is picked per table shape in the menu or with V.
const others = computed(() => seatOrder(players.value, me.value?.id));
const mateList = computed(() => { const ids = new Set(teammates.value.map(p => p.id)); return others.value.filter(p => ids.has(p.id)); });
const oppList = computed(() => { const ids = new Set(opponents.value.map(p => p.id)); return others.value.filter(p => ids.has(p.id)); });
const shape = computed(() => tableShape(mateList.value.length, oppList.value.length));
const layout = computed(() => chosenLayout(shape.value, store.settings.layouts));
const plan = computed(() => arrange(layout.value, mateList.value, opponentTeams(oppList.value)));
const topCount = computed(() => plan.value.top.reduce((n, g) => n + g.players.length, 0));
function setLayout(id) {
  if (!shape.value) return;
  store.settings.layouts = { ...store.settings.layouts, [shape.value]: id };
  saveSettings();
}
const teamLabel = team => team === 'ally' ? 'Allies' : team === 'enemy' ? (plan.value.top.some(g => g.team === 'enemy2') ? 'Enemy team 1' : 'Enemies') : 'Enemy team ' + team.slice(5);
// The side strips' widths, and every row's columns: the top row spans a strip that starts below it.
const STRIP = { sides: 'clamp(170px, 18%, 330px)', column: 'clamp(190px, 20%, 360px)', table: 'clamp(170px, 18%, 330px)' };
const tableStyle = computed(() => {
  const w = STRIP[layout.value] ?? '0px';
  return { '--lw': plan.value.left.length ? w : '0px', '--rw': plan.value.right.length ? w : '0px' };
});
const topColumn = computed(() => `${plan.value.leftFull ? 2 : 1} / ${plan.value.rightFull ? 3 : 4}`);
// Every top-row board is shown side by side. With 4+ boards in it each column is stacked top to bottom, its cards sized to
// fit the column (layout.js).
const compact = computed(() => compactOpponents(topCount.value));
const oppsSize = ref({ w: 0, h: 0 });
let oppsObserver = null;
onMounted(() => {
  if (typeof ResizeObserver !== 'function' || !oppsEl.value) return;
  oppsObserver = new ResizeObserver(([e]) => { oppsSize.value = { w: e.contentRect.width, h: e.contentRect.height }; });
  oppsObserver.observe(oppsEl.value);
  if (laneEl.value) {
    laneObserver = new ResizeObserver(([e]) => { laneW.value = e.contentRect.width; });
    laneObserver.observe(laneEl.value);
  }
});
let laneObserver = null;
onBeforeUnmount(() => { oppsObserver?.disconnect(); laneObserver?.disconnect(); });
const oppsStyle = computed(() => {
  const n = Math.max(1, topCount.value);
  // With teams shown, a divider column between each team's boards.
  const cols = plan.value.teams ? plan.value.top.map(g => `repeat(${g.players.length}, minmax(0, 1fr))`).join(' auto ') : `repeat(${n}, minmax(0, 1fr))`;
  const style = { gridTemplateColumns: cols, gridColumn: topColumn.value };
  if (compact.value) style['--ch'] = opponentCardHeight(n, oppsSize.value.w, oppsSize.value.h) + 'px';
  return style;
});
watch(() => oppsStyle.value['--ch'], () => nextTick(() => requestAnimationFrame(drawArrows)));

// ---------- Game derived ----------
const activeName = computed(() => players.value.find(p => p.id === game.value?.activePlayer)?.name ?? '');
const myTurn = computed(() => game.value && game.value.activePlayer === me.value?.id);
// With Options → Accessibility's turn markers, a board whose player's turn it is (a whole team's under shared team turns) gets a gold edge.
const onTurn = p => !!store.settings.turnMarkers && !!game.value && !p.lost && (game.value.activePlayer === p.id || (game.value.activeTeam ?? []).includes(p.id));
const stack = computed(() => game.value?.stack ?? []);
const hand = computed(() => me.value?.zones.Hand ?? []);
const prompt = computed(() => store.prompt);
const mulligan = computed(() => ['InputConfirmMulligan', 'InputLondonMulligan'].includes(input.value) && hand.value.length > 0);
// Opening hand: who goes first, Forge's question, and Keep N.
const openingTitle = computed(() => {
  const m = prompt.value?.message || '';
  if (/you are going (1st|first)|^you(,)? (are|is) going first/i.test(m)) return 'You Go First';
  if (/going (2nd|second)|is going first/i.test(m)) return 'Opponent Goes First';
  return 'Opening Hand';
});
const openingSub = computed(() => {
  const parts = (prompt.value?.message || '').split(/\n\s*\n/).map(t => t.trim()).filter(Boolean);
  return parts[parts.length - 1] || '';
});
const keepText = computed(() => keepLabel(prompt.value, hand.value.length));
const keepLine = computed(() => keepNote(prompt.value));
watch(() => store.game, () => { peekBoard.value = false; });
const mullStyle = (k, n) => ({ transform: `rotate(${(k - (n - 1) / 2) * 3}deg) translateY(${Math.abs(k - (n - 1) / 2) * 6}px)` });
// Each attacker with its blockers beside it, on the blockers' side: below it for yours and your
// teammates', above it for an opponent's (combat.js).
const ourSide = computed(() => new Set([me.value?.id, ...teammates.value.map(t => t.id)]));
// Auras and Equipment on attackers and blockers, whoever controls them.
const laneAttached = computed(() => attachmentsByHost(game.value?.players ?? []));
const lane = computed(() => (game.value?.combat?.attackers ?? []).map(a => {
  const blockers = a.blockers.map(b => cardsById.value.get(b)).filter(Boolean);
  return { attacker: cardsById.value.get(a.card), blockers, defender: a.defender, below: blockers.some(b => ourSide.value.has(b.controller)) };
}).filter(x => x.attacker));

function clickCard(c) { pauseAutopass(); if (!blockOn(c.id)) seatClickCard(c.id); }
function clickStack(s) { if (targetSet.value.has('stack:' + s.id)) clickStackItem(s.id); else modal.value = { type: 'zoom', card: lookUnder(s.source) }; }
function ok() { passNow(); }
// The current instruction as a banner across the board: Forge's last paragraph, with the rest above it.
const bannerText = computed(() => {
  const x = prompt.value;
  if (!x || !x.message || !input.value || input.value === 'InputPassPriority' || mulligan.value || store.asks.length) return null;
  // Blocking with a creature picked: it waits for the attacker it should block.
  const picked = blockPick.picking != null ? cardsById.value.get(blockPick.picking) : null;
  if (picked && input.value === 'InputBlock') return { main: 'Choose an attacker to block.', sub: `Blocking with ${picked.name}. Click it again to put it back.` };
  // Arena's short captions for combat and targets; Forge's fuller instruction goes above in small type (matchView.js).
  return caption(input.value, x.message, game.value?.selection);
});
// The spell being cast (choosing targets, paying), held at the top of the stack at the right edge.
const casting = computed(() => castingCard(prompt.value));
// Many attackers: smaller tiles in the lane, overlapping past a floor (combat.js). The stack
// column floats over the lane's right side, so leave it the room drawArrows measures.
const stackRoom = ref(0);
const laneStyle = computed(() => {
  const ch = boardCh.value;
  const room = stack.value.length || casting.value ? stackRoom.value : 0;
  // laneW is the content box, so it already leaves out the room padding.
  const f = laneFit(laneW.value, lane.value.map(l => l.blockers.length), ch);
  return { pair: { '--ch': f.ch + 'px' }, gap: f.gap + 'px', room: room + 'px' };
});
watch(() => laneStyle.value.pair['--ch'] + laneStyle.value.gap, () => nextTick(() => requestAnimationFrame(drawArrows)));
const fan = computed(() => stackFan(stack.value));
const controllerName = id => players.value.find(p => p.id === id)?.name;
// The large card at the right edge: the card under the mouse (except in the hand, which raises
// itself), or the card the current prompt is about. A face-down card of this player's shows its face.
const inspected = computed(() => {
  const h = hovered.value;
  if (h && !h.hidden && h.zone !== 'Hand') return lookUnder(h);
  return bannerText.value && !casting.value && prompt.value?.card && !prompt.value.card.hidden ? lookUnder(prompt.value.card) : null;
});
// Reminder panels beside the inspected card: one per counter type, one per keyword.
const reminders = computed(() => remindersFor(inspected.value));
// A raised hand card's reminders sit beside it, as Arena shows them.
const handTip = ref(null);   // { card, left }
const handTips = computed(() => handTip.value ? remindersFor(handTip.value.card) : []);
// The server says whether this seat won: in a team game Forge may name a teammate as the winner.
const endKind = computed(() => {
  const g = store.gameOver;
  if (!g) return 'draw';
  if (g.won != null) return g.draw ? 'draw' : g.won ? 'win' : 'lose';
  if (!g.winner) return 'draw';
  return g.winner === me.value?.name ? 'win' : 'lose';
});
function cancel() { if (prompt.value?.cancelEnabled) press('cancel'); }
function zone(player, z) { modal.value = { type: 'zone', player: player.id, zone: z }; }
const zoneCards = computed(() => modal.value?.type === 'zone' ? players.value.find(p => p.id === modal.value.player)?.zones[modal.value.zone] ?? [] : []);
const zoneTitle = computed(() => {
  if (modal.value?.type !== 'zone') return '';
  const p = players.value.find(x => x.id === modal.value.player);
  return `${p?.id === me.value?.id ? 'Your' : p?.name + "'s"} ${modal.value.zone.toLowerCase()}`;
});
// A library shows only its top card, when the seat may see it (Socket Forge's protocol, Player).
const zoneSub = computed(() => {
  if (modal.value?.type !== 'zone') return '';
  if (modal.value.zone !== 'Library') return `${zoneCards.value.length} cards.`;
  const n = players.value.find(p => p.id === modal.value.player)?.counts?.Library ?? 0;
  return `The top card of ${n}.`;
});
function leave() { modal.value = null; store.screen = 'menu'; }

// ---------- Puzzle ----------
// One of Forge's puzzles (game.puzzle, from the server): its goal stays on the board, open when the
// game starts as Forge shows it. The end screen (GameEnd) offers it again or another puzzle.
const puzzle = computed(() => game.value?.puzzle ?? null);
const goalOpen = ref(true);
watch(() => puzzle.value?.id, id => { if (id) goalOpen.value = true; });

// ---------- Turn banner ----------
watch(() => game.value?.turn, (t, old) => {
  if (!t || t === old) return;
  // With shared team turns (Two-Headed Giant) a teammate's turn is your team's turn.
  const ours = myTurn.value || teammates.value.some(p => p.id === game.value.activePlayer);
  const title = myTurn.value ? 'Your turn' : ours ? "Your team's turn" : opponents.value.length > 1 ? `${activeName.value}'s turn` : "Opponent's turn";
  banner.value = { title, sub: `Turn ${t}`, key: t, mine: ours };
  setTimeout(() => { if (banner.value?.key === t) banner.value = null; }, 2100);
});

// ---------- Arrows ----------
function drawArrows() {
  const t = tableEl.value; if (!t) { svg.value = ''; return; }
  const box = t.getBoundingClientRect();
  const center = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2 - box.left, r.top + r.height / 2 - box.top]; };
  const sc = t.querySelector('.stackcol');
  const room = sc ? Math.max(0, Math.round(box.right - sc.getBoundingClientRect().left + 12)) : 0;
  if (Math.abs(room - stackRoom.value) > 12) stackRoom.value = room;   // not for a hovered item's 8px nudge
  let out = '<defs><marker id="ah" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#e0565b"/></marker><marker id="bh" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#4d8ff0"/></marker></defs>';
  for (const l of lane.value) {
    const a = t.querySelector(`.lane [data-card="${l.attacker.id}"]`); if (!a) continue;
    if (!l.blockers.length && l.defender) {
      const [kind, id] = l.defender.split(':');
      const d = kind === 'player' ? t.querySelector(`[data-avatar="${id}"]`) : t.querySelector(`.field [data-card="${id}"]`);
      // From the attacker's edge facing the defender, so the arrow doesn't cross the card; thinner
      // and fainter when many attack, so a wide attack stays readable.
      if (d) {
        const ra = a.getBoundingClientRect(), [x2, y2] = center(d);
        const x1 = ra.left + ra.width / 2 - box.left;
        const y1 = (y2 < ra.top + ra.height / 2 - box.top ? ra.top : ra.bottom) - box.top;
        const many = lane.value.length > 6;
        out += `<path d="M${x1},${y1} Q${(x1 + x2) / 2 + 40},${(y1 + y2) / 2} ${x2},${y2}" stroke="#e0565b" stroke-width="${many ? 2 : 3}" fill="none" marker-end="url(#ah)" opacity="${many ? 0.6 : 0.9}"/>`;
      }
    }
    // Blockers sit beside their attacker in the lane, so they need no arrow.
  }
  // Arrows from the top of the stack to its targets are drawn by drawFxArcs.
  svg.value = out;
}
// Choosing targets: an arrow from the spell at the stack to the pointer, snapping to a target under
// it, and one to each target already chosen.
const aimSvg = ref('');
let pointer = null;
function drawAim() {
  const t = tableEl.value;
  if (blockPick.picking != null) { drawBlockAim(t); return; }
  const src = t?.querySelector('.stackcol .sitem.casting');
  if (!src || !aiming(prompt.value)) { aimSvg.value = ''; return; }
  const box = t.getBoundingClientRect(), r = src.getBoundingClientRect();
  const x1 = r.left - box.left + 6, y1 = r.top + r.height * 0.4 - box.top;
  const mid = el => { const q = el.getBoundingClientRect(); return [q.left + q.width / 2 - box.left, q.top + q.height / 2 - box.top]; };
  const find = ref => { const [kind, id] = ref.split(':'); return kind === 'player' ? t.querySelector(`[data-avatar="${id}"]`) : t.querySelector(`.field [data-card="${id}"], .lane [data-card="${id}"], .stackcol [data-card="${id}"]`); };
  let out = '';
  for (const ref of game.value?.selection?.chosen ?? []) {
    const d = find(ref); if (!d) continue;
    const [x2, y2] = mid(d);
    out += `<path class="aimarc set" d="${arcPath(x1, y1, x2, y2, 70)}"/>`;
  }
  if (pointer) {
    const over = document.elementFromPoint(pointer.x, pointer.y)?.closest('[data-card], [data-avatar]');
    const ref = over && (over.dataset.avatar != null ? 'player:' + over.dataset.avatar : 'card:' + over.dataset.card);
    const [x2, y2] = over && targetSet.value.has(ref) ? mid(over) : [pointer.x - box.left, pointer.y - box.top];
    out += `<path class="aimarc live" d="${arcPath(x1, y1, x2, y2, 70)}"/><circle class="aimdot" cx="${x2}" cy="${y2}" r="6"/>`;
  }
  aimSvg.value = out;
}
// Blocking: an arrow from the creature picked to block to the pointer, snapping to an attacker
// under it (combat.js blockClick).
function drawBlockAim(t) {
  const src = t?.querySelector(`.field [data-card="${blockPick.picking}"]`);
  if (!src) { aimSvg.value = ''; return; }
  const box = t.getBoundingClientRect(), r = src.getBoundingClientRect();
  const x1 = r.left + r.width / 2 - box.left, y1 = r.top + 6 - box.top;
  let x2 = x1, y2 = y1 - 60;
  if (pointer) {
    const over = document.elementFromPoint(pointer.x, pointer.y)?.closest('.lane .pair .card.attacker');
    if (over) { const q = over.getBoundingClientRect(); x2 = q.left + q.width / 2 - box.left; y2 = q.bottom - 8 - box.top; }
    else { x2 = pointer.x - box.left; y2 = pointer.y - box.top; }
  }
  aimSvg.value = `<path class="aimarc live block" d="${arcPath(x1, y1, x2, y2, 40)}"/><circle class="aimdot block" cx="${x2}" cy="${y2}" r="6"/>`;
}
// Dragging from one of your creatures while blocking picks it, and letting go on an attacker
// blocks with it; a click still picks it and a second click on the attacker blocks.
let drag = null;
let dragged = 0;
function onPress(c, e) {
  if (input.value !== 'InputBlock' || e.button !== 0) return;
  drag = { id: c.id, x: e.clientX, y: e.clientY, moved: false };
}
function onRelease(e) {
  const d = drag; drag = null;
  if (!d?.moved) return;
  dragged = Date.now();
  const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('.lane .pair .card.attacker');
  if (over && blockPick.picking === d.id) { pauseAutopass(); blockOn(+over.dataset.card); }
  requestAnimationFrame(drawAim);
}
// The click that ends a drag lands on whatever is under the pointer: don't let it count.
function onClickCapture(e) { if (Date.now() - dragged < 250) { e.stopPropagation(); e.preventDefault(); } }
window.addEventListener('pointerup', onRelease);
onBeforeUnmount(() => window.removeEventListener('pointerup', onRelease));
watch(() => blockPick.picking, () => nextTick(() => requestAnimationFrame(drawAim)));

let aimFrame = 0;
function onMove(e) {
  if (drag && !drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) {
    drag.moved = true;
    if (blockPick.picking !== drag.id) { pauseAutopass(); blockOn(drag.id); }
  }
  if (blockPick.picking != null) {
    pointer = { x: e.clientX, y: e.clientY };
    if (!aimFrame) aimFrame = requestAnimationFrame(() => { aimFrame = 0; drawAim(); });
    return;
  }
  if (!aiming(prompt.value)) { if (aimSvg.value) aimSvg.value = ''; pointer = null; return; }
  pointer = { x: e.clientX, y: e.clientY };
  if (!aimFrame) aimFrame = requestAnimationFrame(() => { aimFrame = 0; drawAim(); });
}
watch(() => [prompt.value, game.value?.selection?.chosen?.join(',')], () => nextTick(() => requestAnimationFrame(drawAim)));

// Cards that moved slide to their new place (motion.js), so draw again once they arrive: an arrow
// drawn at once starts where a blocker was before it moved into the lane.
let arrowTimer = null;
watch(() => [store.state, hovered.value], () => nextTick(() => {
  requestAnimationFrame(drawArrows);
  clearTimeout(arrowTimer);
  arrowTimer = setTimeout(drawArrows, moveMs() + 40);
}), { deep: false });
onBeforeUnmount(() => clearTimeout(arrowTimer));

// ---------- Card motion ----------
// Record where cards are before each redraw, then animate them to where they end up.
let snap = null;
let lastCards = new Map();
watch(() => store.state, () => { snap = store.state ? capture(matchEl.value) : null; }, { flush: 'pre' });
let lastState = null;
watch(() => store.state, () => {
  if (snap && store.state) play(matchEl.value, snap, lastCards, cardsById.value);
  snap = null;
  lastCards = new Map(cardsById.value);
  const events = store.state && lastState ? diff(lastState, store.state) : [];
  lastState = store.state;
  react(events);
}, { flush: 'post' });

// ---------- Effects and sound ----------
const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const fxSvg = ref('');
function react(events) {
  let hitSound = false;
  for (const e of events) {
    if (e.type === 'cast') sfx.cast();
    else if (e.type === 'land') sfx.land();
    else if (e.type === 'attack') sfx.attack();
    else if (e.type === 'combatDamage') { if (!swungFor.has(combatKey(e.attackers))) { swing(e.attackers); setTimeout(() => sfx.hit(), 200); } hitSound = true; }
    else if (e.type === 'damage' && !hitSound) { sfx.hit(); hitSound = true; }
    else if (e.type === 'myTurn') sfx.myTurn();
    else if (e.type === 'turn') sfx.turn();
  }
}
watch(() => store.gameOver, g => { if (g) (endKind.value === 'win' ? sfx.win : sfx.lose)(); });
watch(() => store.settings.motion, k => setMotionScale(k), { immediate: true });

// Arcs from the top of the stack to what it targets, while it is there.
watch(() => store.state, () => nextTick(() => {
  requestAnimationFrame(drawFxArcs);
  setTimeout(drawFxArcs, moveMs() + 40);
}));
function drawFxArcs() {
  const t = tableEl.value; if (!t) return;
  const top = game.value?.stack?.[0];
  const src = top && t.querySelector('.stackcol .sitem.top');
  if (!src || !top.targets?.length) { fxSvg.value = ''; return; }
  const box = t.getBoundingClientRect();
  const r = src.getBoundingClientRect();
  // From the card's left edge, as the targeting arrow does, so the arc doesn't cross the card.
  const x1 = r.left - box.left + 6, y1 = r.top + r.height * 0.4 - box.top;
  let out = '';
  for (const ref of top.targets) {
    const [kind, id] = ref.split(':');
    const d = kind === 'player' ? t.querySelector(`[data-avatar="${id}"]`) : t.querySelector(`.field [data-card="${id}"], .lane [data-card="${id}"], .stackcol [data-card="${id}"]`);
    if (!d) continue;
    const q = d.getBoundingClientRect(); const x2 = q.left + q.width / 2 - box.left, y2 = q.top + q.height / 2 - box.top;
    out += `<path class="fxarc" d="${arcPath(x1, y1, x2, y2, 90)}"/>`;
  }
  fxSvg.value = out;
}

// Forge usually goes through combat damage within one update, so the client rarely sees the damage
// step itself. Instead, when an update ends combat or changes life or damage while attackers are
// in the lane, hold that update half a second and swing the attackers on the board as it stands.
const swungFor = new Set();
const combatKey = atk => atk.map(a => a.card).sort().join(',') + '@' + (game.value?.turn ?? '');
const unhook = onBeforeState((prev, next) => {
  const atk = prev?.board?.combat?.attackers ?? [];
  if (!atk.length || reducedMotion()) return 0;
  const g1 = prev.board, g2 = next.board;
  const lifeDrop = g2.players.some(p => (g1.players.find(x => x.id === p.id)?.life ?? p.life) > p.life);
  const damaged = g2.players.some(p => p.zones.Battlefield.some(c => (c.damage || 0) > (g1.players.flatMap(x => x.zones.Battlefield).find(x => x.id === c.id)?.damage || 0)));
  const combatOver = !(g2.combat?.attackers ?? []).length;
  if (!(lifeDrop || damaged || combatOver)) return 0;
  const key = combatKey(atk);
  if (swungFor.has(key) || !(lifeDrop || damaged)) return 0;
  swungFor.add(key);
  swing(atk);
  setTimeout(() => sfx.hit(), 200);
  return 480;
});
onBeforeUnmount(unhook);

/** Attackers lunge toward what they hit, then return; the target flashes. */
function swing(attackers) {
  if (reducedMotion()) return;
  nextTick(() => {
    const t = tableEl.value; if (!t) return;
    for (const a of attackers) {
      const el = t.querySelector(`.lane [data-card="${a.card}"]`); if (!el) continue;
      let target = null;
      if (a.blockers.length) target = t.querySelector(`.lane [data-card="${a.blockers[0]}"]`);
      else if (a.defender) {
        const [kind, id] = a.defender.split(':');
        target = kind === 'player' ? t.querySelector(`[data-avatar="${id}"]`) : t.querySelector(`[data-card="${id}"]`);
      }
      if (!target) continue;
      const r1 = el.getBoundingClientRect(), r2 = target.getBoundingClientRect();
      const dx = (r2.left + r2.width / 2 - (r1.left + r1.width / 2)) * 0.55;
      const dy = (r2.top + r2.height / 2 - (r1.top + r1.height / 2)) * 0.55;
      const base = getComputedStyle(el).transform; const b = base === 'none' ? '' : base;
      el.animate([{ transform: base === 'none' ? 'none' : base }, { transform: `translate(${dx}px, ${dy}px) rotate(${dx > 0 ? 6 : -6}deg) ${b}`, offset: 0.45 }, { transform: base === 'none' ? 'none' : base }],
        { duration: 520, easing: 'cubic-bezier(.3,.7,.3,1)' });
      setTimeout(() => {
        const box = t.getBoundingClientRect(); const q = target.getBoundingClientRect();
        const flash = document.createElement('div');
        flash.className = 'impact';
        flash.style.left = (q.left + q.width / 2 - box.left) + 'px';
        flash.style.top = (q.top + q.height / 2 - box.top) + 'px';
        t.appendChild(flash);
        setTimeout(() => flash.remove(), 600);
      }, 230);
    }
  });
}

// ---------- Input ----------
function onKey(e) {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') return;
  const action = keyAction(e, input.value);
  if (action === 'menu') { modal.value = modal.value ? null : { type: 'menu' }; e.preventDefault(); return; }
  if (modal.value || store.asks.length) return;
  if (action === 'ok') { e.preventDefault(); ok(); return; }
  // Any other key tap stops a pass countdown, so the player can think.
  if (!['shift', 'control', 'alt', 'meta'].includes(e.key.toLowerCase())) pauseAutopass();
  if (action === 'holdPriority') { if (!e.repeat) holdPriority(true); return; }
  if (action) e.preventDefault();
  if (action === 'toggleFull') { holdPriority(false); store.settings.fullControl = !store.settings.fullControl; saveSettings(); }
  else if (action === 'passTurn') passTurn();
  else if (action === 'undo') undo();
  else if (action === 'alphaStrike') attackWithEverything();
  else if (action === 'autoPay') passNow();
  else if (action === 'concede') modal.value = { type: 'concede' };
  else if (action === 'stack') stackBig.value = !stackBig.value;
  else if (action === 'log') drawer.value = !drawer.value;
  else if (action === 'controls') modal.value = { type: 'hotkeys' };
  else if (action === 'layout' && shape.value) {
    const id = nextLayout(shape.value, layout.value);
    setLayout(id);
    toast(LAYOUTS[shape.value].find(([x]) => x === id)[1], 'info', 'Layout');
  }
}
function onKeyUp(e) { if (e.key === 'Control') holdPriority(false); }
function onBlur() { holdPriority(false); }
function onOver(e) {
  // A compact portrait stands for its player's commander (data-hover-card).
  const el = e.target.closest('[data-card], [data-hover-card]');
  hovered.value = el ? cardsById.value.get(+(el.dataset.card ?? el.dataset.hoverCard)) ?? null : null;
  const inHand = el && el.closest('.handfan') && hovered.value && !hovered.value.hidden;
  if (!inHand) { handTip.value = null; return; }
  const box = tableEl.value.getBoundingClientRect(), r = el.getBoundingClientRect();
  handTip.value = { card: hovered.value, ...tipSide({ left: r.left - box.left, width: r.width }, box.width) };
}
function onContext(e) {
  const el = e.target.closest('[data-card]');
  if (!el) return;
  const c = cardsById.value.get(+el.dataset.card);
  if (c && !c.hidden) { e.preventDefault(); modal.value = { type: 'zoom', card: lookUnder(c) }; }
}
onMounted(() => { fit(); window.addEventListener('resize', fit); window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKeyUp); window.addEventListener('blur', onBlur); });
onBeforeUnmount(() => { window.removeEventListener('resize', fit); window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKeyUp); window.removeEventListener('blur', onBlur); holdPriority(false); });
watch(() => [opponents.value.length, teammates.value.length, layout.value, store.settings.hover], () => nextTick(fit));

// The Controls page (H): keys, mouse, passing and plays (controls.js).
const fanStyle = (k, n) => ({ transform: `rotate(${(k - (n - 1) / 2) * Math.min(4, 30 / Math.max(n, 1))}deg) translateY(${Math.abs(k - (n - 1) / 2) * 3}px)` });
</script>

<template>
  <div ref="matchEl" class="match" @mouseover="onOver" @pointermove="onMove" @click.capture="onClickCapture" @contextmenu="onContext">
    <!-- The picture behind the game (scene.js). -->
    <div class="bg" :class="{ art: picture }" :style="picture ? { '--art': `url(${JSON.stringify(picture)})` } : null"></div>
    <div ref="tableEl" class="table" :class="{ selecting, compactopps: compact }" :style="tableStyle">
      <div class="railslot"></div>
      <div ref="oppsEl" class="opps" :class="{ many: topCount > 1 && !compact, compact, teamsrow: plan.teams }" :style="oppsStyle">
        <template v-for="(g, gi) in plan.top" :key="g.team">
        <div v-if="gi && plan.teams" class="teamdiv"></div>
        <div v-for="(o, k) in g.players" :key="o.id" class="oppcol" :class="[{ compact, onturn: onTurn(o) }, plan.teams ? 't-' + g.team : '']">
          <span v-if="plan.teams && k === 0" class="teamlabel">{{ teamLabel(g.team) }}</span>
          <template v-if="compact">
            <Portrait :player="o" compact :hover-card="hoverCommander(o, cardsById)" @rules="openRules(o)" />
            <div class="nametag"><b>{{ o.name }}</b><span v-if="kindOf(o)">{{ kindOf(o) }}</span></div>
            <HandBacks :player="o" compact />
            <Battlefield :player="o" opp compact @zone="z => zone(o, z)" />
          </template>
          <template v-else>
            <div class="nametag top"><b>{{ o.name }}</b><span v-if="kindOf(o)">{{ kindOf(o) }}</span></div>
            <Portrait :player="o" @rules="openRules(o)" />
            <Battlefield :player="o" opp @zone="z => zone(o, z)" />
          </template>
        </div>
        </template>
      </div>
      <!-- Boards at the sides (Sides, Ally column, Table), turned to face the middle or upright. -->
      <div v-if="plan.left.length" class="sidestrip left" :style="{ gridRow: plan.leftFull ? '2 / 5' : '3 / 5' }">
        <SeatBoard v-for="s in plan.left" :key="s.player.id" :player="s.player" :team="s.team" :turn="plan.turned ? 90 : 0" :base="boardCh" @zone="z => zone(s.player, z)" />
      </div>
      <div v-if="plan.right.length" class="sidestrip right" :style="{ gridRow: plan.rightFull ? '2 / 5' : '3 / 5' }">
        <SeatBoard v-for="s in plan.right" :key="s.player.id" :player="s.player" :team="s.team" :turn="plan.turned ? 270 : 0" :base="boardCh" @zone="z => zone(s.player, z)" />
      </div>
      <div ref="laneEl" class="lane" :style="{ '--lanegap': laneStyle.gap, paddingRight: `calc(10px + ${laneStyle.room})` }">
        <div v-if="bannerText" class="promptbanner" :class="{ withcombat: lane.length }"><small v-if="bannerText.sub">{{ bannerText.sub }}</small><b>{{ bannerText.main }}</b>
          <!-- The cards a yes-or-no question during an effect is about (prompt.cards), such as the ones it chose from graveyards. -->
          <div v-if="prompt?.cards?.length" class="promptcards"><CardTile v-for="c in prompt.cards" :key="c.id" :card="c" plain /></div></div>
        <div v-for="l in lane" :key="l.attacker.id" class="pair" :class="{ below: l.below, above: l.blockers.length && !l.below }" :style="laneStyle.pair">
          <!-- Each with what is attached to it, as on the battlefield (grouping.js attachmentsByHost). -->
          <div class="host">
            <CardTile v-for="a in laneAttached.get(l.attacker.id) || []" :key="a.id" :card="a" variant="land" class="attached" @click="clickCard(a)" />
            <CardTile :card="l.attacker" variant="tile" class="attacker" @click="clickCard(l.attacker)" />
          </div>
          <div v-if="l.blockers.length" class="blockrow">
            <div v-for="b in l.blockers" :key="b.id" class="host">
              <CardTile v-for="a in laneAttached.get(b.id) || []" :key="a.id" :card="a" variant="land" class="attached" @click="clickCard(a)" />
              <CardTile :card="b" variant="tile" class="blocker" @click="clickCard(b)" />
            </div>
          </div>
        </div>
        <span v-if="!lane.length && !bannerText && !store.connected" class="hint">Not connected</span>
      </div>
      <!-- Your board. -->
      <div v-if="me" class="myrow" :class="{ onturn: onTurn(me) }">
        <Battlefield :player="me" @zone="z => zone(me, z)" @press="onPress" />
      </div>
      <div v-else class="myrow"></div>
      <div class="hand">
        <div class="handfan" :style="{ '--n': hand.length }">
          <CardTile v-for="(c, k) in hand" :key="c.id" :card="c" :style="fanStyle(k, hand.length)" @click="clickCard(c)" />
        </div>
      </div>
      <Portrait v-if="me" :player="me" mine class="myportrait" @rules="openRules(me)" />
      <div v-if="me" class="nametag bottom"><b>{{ me.name }}</b><span v-if="me.counts.Command" class="cmdlink" @click="zone(me, 'Command')">Command zone ({{ me.counts.Command }})</span></div>
      <!-- The stack at the right edge, Arena-style: the top object in front, older ones fanned behind it,
           and above them the spell being cast while its targets and cost are chosen. -->
      <div v-if="stack.length || casting" class="stackcol" :class="{ big: stackBig, cast: casting }" :style="{ '--depth': fan.items.length }">
        <div class="stacklabel">{{ casting ? 'Casting' : 'Stack' }}<template v-if="stack.length"> · {{ stack.length }}</template></div>
        <div class="stackpile">
          <div v-if="casting" class="sitem casting mine" :data-card="casting.id" @click="modal = { type: 'zoom', card: lookUnder(casting) }">
            <img v-if="fullImage(casting)" :src="fullImage(casting)" alt="">
            <div v-else class="abilitycard"><b>{{ casting.name }}</b><small>{{ casting.text }}</small></div>
          </div>
          <div v-for="{ item: s, depth } in fan.items" :key="s.id" class="sitem" :class="{ top: depth === 0, valid: targetSet.has('stack:' + s.id), mine: s.controller === me?.id }"
            :style="{ '--k': depth + (casting ? 1 : 0) }" :data-card="s.source?.id" :title="s.text" @click="clickStack(s)">
            <img v-if="s.kind === 'spell' && s.source && fullImage(s.source)" :src="fullImage(s.source)" alt="">
            <AbilityCard v-else :source="s.source" :text="s.text" />
            <small class="who">{{ controllerName(s.controller) }}</small>
            <!-- Forge's auto-yield (yields.js): always pass when this ability is on the stack. -->
            <button v-if="!watchingSeat && autoYieldControl(s)" class="alwayspass" :class="{ on: s.autoYield }"
              :title="s.autoYield ? 'You always pass on this ability. Click to stop.' : 'Always pass when this ability is on the stack (Forge\'s auto-yield). Undo from the menu.'"
              @click.stop="alwaysPass(s.yieldKey, !s.autoYield)">{{ s.autoYield ? '✓ Always pass' : 'Always pass' }}</button>
          </div>
        </div>
        <div v-if="fan.more" class="stackmore">+{{ fan.more }} more</div>
      </div>
      <div v-if="handTips.length" class="handtips" :style="{ left: handTip.left + 'px' }"><div v-for="r in handTips" :key="r.name"><b>{{ r.name }}</b>{{ r.text }}</div></div>
      <div v-if="inspected" class="inspector"><div v-if="reminders.length" class="reminders"><div v-for="r in reminders" :key="r.name"><b>{{ r.name }}</b>{{ r.text }}</div></div><div v-if="inspected.lookingUnder" class="facedown-tag">Face down</div><DrawnCard v-if="inspected.artOnly" :card="inspected" /><img v-else-if="fullImage(inspected)" :src="fullImage(inspected)" alt=""><div v-else class="nameplate"><b>{{ inspected.name }}</b><br>{{ inspected.text }}</div></div>
      <PassButton v-if="!watchingSeat" />
      <BangRole v-if="bang?.you && !watchingSeat" />
      <ModeNotes v-if="!bang" class="matchnotes" match />
      <button class="logbtn" @click="drawer = !drawer">Log</button>
      <button class="chatbtn" :aria-label="chatUnread ? `Chat, ${chatUnread} new` : 'Chat'" @click="chatOpen = !chatOpen">Chat<span v-if="chatUnread" class="chatcount">{{ chatUnread }}</span></button>
      <ChatBubbles class="matchbubbles" :hidden="chatOpen" @open="chatOpen = true" />
      <div class="cornerbtns"><button title="Controls (H)" @click="modal = { type: 'hotkeys' }">?</button><button title="Menu (Esc)" @click="modal = { type: 'menu' }">⚙</button></div>
      <svg class="arrows" v-html="svg"></svg>
      <svg class="arrows fx" v-html="fxSvg"></svg>
      <svg class="arrows aim" v-html="aimSvg"></svg>
      <div v-if="banner" :key="banner.key" class="banner" :class="banner.mine ? 'mine' : 'theirs'"><div class="band"><b>{{ banner.title }}</b><span>{{ banner.sub }}</span></div></div>
      <DiceRoll />
      <div class="toasts"><div v-for="t in store.toasts" :key="t.id" class="toast" :class="t.kind">{{ t.title ? t.title + ': ' : '' }}{{ t.message }}</div></div>
      <div v-if="!store.connected" class="status bad">Reconnecting to the server…</div>
      <div v-if="puzzle" class="puzzlegoal" :class="{ open: goalOpen }">
        <button class="pgtoggle" :aria-expanded="goalOpen" @click="goalOpen = !goalOpen"><b>Goal</b> {{ goalLine(puzzle) }}</button>
        <div v-if="goalOpen" class="pgbody">
          <div class="pgname">{{ puzzle.name }}<template v-if="puzzle.difficulty"> · {{ puzzle.difficulty }}</template></div>
          <p v-for="(t, i) in paragraphs(puzzle.description)" :key="i">{{ t }}</p>
        </div>
      </div>
      <div v-if="watchingSeat || waiting.length" class="seatnote">
        <span v-if="watchingSeat">Watching {{ seatName }}. This page can't act for it.</span>
        <span v-for="s in waiting" :key="s.seat">Waiting for {{ s.name }} to come back.</span>
      </div>
    </div>

    <ChatPanel v-if="chatOpen" class="chatdrawer" @close="chatOpen = false" />
    <div v-if="drawer" class="drawer">
      <div class="box" style="border:0;border-radius:10px 10px 0 0"><h3><span>Game log</span><button style="padding:0 8px" @click="drawer = false">×</button></h3></div>
      <div class="body"><div v-for="(l, i) in [...(game?.log ?? [])].reverse()" :key="i">{{ l }}</div></div>
    </div>

    <!-- A format's rules cards (the Horde's), in a panel at the left like a zone of their own; hover one to read it. -->
    <div v-if="rulesPlayer && rulesShown.length" class="drawer rulesdrawer">
      <div class="box" style="border:0;border-radius:10px 10px 0 0"><h3><span>{{ rulesPlayer.name }}'s rules · {{ rulesShown.length }}</span><button style="padding:0 8px" @click="rulesPanel = null">×</button></h3></div>
      <div class="body"><CardTile v-for="c in rulesShown" :key="c.id" :card="c" /></div>
    </div>

    <div v-if="mulligan && !store.asks.length && !peekBoard && !watchingSeat" class="mulligan">
      <div class="mtitle">{{ openingTitle }}</div>
      <div class="msub">{{ openingSub }}</div>
      <div class="mfan"><CardTile v-for="(c, k) in hand" :key="c.id" :card="c" :style="mullStyle(k, hand.length)" @click="clickCard(c)" /></div>
      <div class="mbuttons">
        <button v-if="prompt.cancelEnabled" class="ctxbtn" @click="cancel()">{{ prompt.cancel }}</button>
        <button class="passbtn" :disabled="!prompt.okEnabled" @click="ok"><span class="lbl">{{ keepText }}</span></button>
      </div>
      <div v-if="keepLine" class="mnote">{{ keepLine }}</div>
      <button class="peek" @click="peekBoard = true">View battlefield</button>
    </div>
    <button v-if="mulligan && peekBoard" class="peekback primary" @click="peekBoard = false">Back to your hand</button>

    <div v-if="modal?.type === 'zone'" class="veil" @click.self="modal = null">
      <div class="modal"><h2>{{ zoneTitle }}</h2><div class="sub">{{ zoneSub }} Right-click a card to enlarge it.</div>
        <div class="cardgrid"><CardTile v-for="c in zoneCards" :key="c.id" :card="c" @click="clickCard(c)" /><div v-if="!zoneCards.length" class="empty">Empty.</div></div>
        <div class="foot"><button @click="modal = null">Close</button></div></div>
    </div>
    <CardZoom v-if="modal?.type === 'zoom' && modal.card" :card="modal.card" @close="modal = null" />
    <div v-if="modal?.type === 'hotkeys'" class="veil" @click.self="modal = null">
      <div class="modal controls"><h2>Controls</h2><template v-for="sec in CONTROLS" :key="sec.title"><h3>{{ sec.title }}</h3><table class="hotkeys"><tr v-for="[k, v] in sec.rows" :key="k"><td><kbd v-if="sec.title === 'Keys'">{{ k }}</kbd><b v-else>{{ k }}</b></td><td>{{ v }}</td></tr></table></template>
        <div class="foot"><button @click="modal = null">Close</button></div></div>
    </div>
    <div v-if="modal?.type === 'menu'" class="veil" @click.self="modal = null">
      <div class="modal settings" style="min-width:380px"><h2>Menu</h2>
        <label v-if="shape">Table layout (V)
          <select :value="layout" @change="setLayout($event.target.value)"><option v-for="[id, label] in LAYOUTS[shape]" :key="id" :value="id">{{ label }}</option></select></label>
        <label>Enlarge cards on mouse over
          <select v-model.number="store.settings.hover" @change="saveSettings(); fit()"><option :value="1">Off</option><option :value="1.08">108%</option><option :value="1.2">120%</option><option :value="1.35">135%</option><option :value="1.5">150%</option></select></label>
        <label v-if="store.settings.llmContent">AI annotations: advice on your decisions <input v-model="store.settings.aiAnnotations" type="checkbox" @change="saveSettings()"></label>
        <label>Full control: stop at every priority (F) <input v-model="store.settings.fullControl" type="checkbox" @change="saveSettings()"></label>
        <label>With something on the stack, wait at least
          <select v-model.number="store.settings.stackSeconds" @change="saveSettings()"><option :value="0">No wait</option><option :value="1">1 second</option><option :value="2">2 seconds</option><option :value="3">3 seconds</option><option :value="5">5 seconds</option></select></label>
        <label>Card movement
          <select v-model.number="store.settings.motion" @change="saveSettings()"><option :value="2.5">Slowest</option><option :value="1.6">Slow</option><option :value="1">Normal</option><option :value="0.6">Fast</option></select></label>
        <label>Rope on your decisions after
          <select v-model.number="store.settings.ropeSeconds" @change="saveSettings()"><option :value="15">15 seconds</option><option :value="30">30 seconds</option><option :value="60">60 seconds</option><option :value="120">2 minutes</option><option :value="0">Off</option></select></label>
        <label>When you could respond, pass after
          <select v-model.number="store.settings.responseSeconds" @change="saveSettings()"><option :value="3">3 seconds</option><option :value="5">5 seconds</option><option :value="8">8 seconds</option><option :value="15">15 seconds</option><option :value="0">Never: wait for me</option></select></label>
        <label>Sound <span><input v-model="store.settings.sound" type="checkbox" @change="saveSettings()"> <input v-model.number="store.settings.volume" type="range" min="0" max="1" step="0.05" :disabled="!store.settings.sound" @change="saveSettings()"></span></label>
        <label>Music volume <input v-model.number="store.settings.musicVolume" type="range" min="0" max="1" step="0.05" aria-label="Music volume" @change="saveSettings()"></label>
        <label>Phase stops <button @click="store.settings.stops = DEFAULT_STOPS; savePersonal()">Reset</button></label>
        <!-- The abilities Forge always passes on for this seat (yields.js), each with a way back. -->
        <div v-if="store.state?.autoYields?.length && !watchingSeat" class="autoyields"><span>Always passing on</span>
          <div v-for="k in store.state.autoYields" :key="k" class="autoyield"><small>{{ k }}</small><button @click="alwaysPass(k, false)">Stop</button></div></div>
        <label v-if="store.lobby && leads()">Players <button @click="modal = { type: 'players' }">Change…</button></label>
        <SceneChoice v-if="canLeave(store.welcome)" />
        <div class="foot"><button @click="modal = { type: 'concede' }">Concede</button><button v-if="runs" @click="modal = { type: 'endGame' }">End game</button><button v-if="canLeave(store.welcome)" @click="leave">Leave game</button><button class="primary" @click="modal = null">Resume</button></div>
      </div>
    </div>
    <div v-if="modal?.type === 'players'" class="veil" @click.self="modal = null">
      <GamePlayers @close="modal = null" />
    </div>
    <div v-if="modal?.type === 'endGame'" class="veil">
      <div class="modal"><h2>End this game for everyone?</h2><div class="sub">The game stops for every player, and is saved as ended.</div>
        <div class="foot"><button @click="modal = null">Keep playing</button><button class="primary" @click="endGame(); modal = null">End game</button></div></div>
    </div>
    <div v-if="modal?.type === 'concede'" class="veil">
      <div class="modal"><h2>Concede this game?</h2><div class="foot"><button @click="modal = null">Keep playing</button><button class="primary" @click="concede(); modal = null">Concede</button></div></div>
    </div>
    <div v-if="store.gameOver && !hideEnd && !store.asks.length" class="endscreen" :class="endKind">
      <button class="viewbf" @click="hideEnd = true">View Battlefield</button>
      <GameEnd :end-kind="endKind" @done="modal = null; hideEnd = false" />
    </div>
  </div>
</template>
