<script setup>
import { ref, computed, watch } from 'vue';
import { store } from '../store.js';
import { answer, press, isWatching, canCountX, countX } from './match.js';
import { cancelSetup } from '../drafts/actions.js';
import { fullImage } from '../cards/images.js';
import { cardsById, input, game } from './game.js';
import { problem, suggest, canAdd } from '@game-night/shared/assign.mjs';
import { payableOptions, maxPayable } from '../app/numbers.js';
import { typedAnswer, xAmounts, stepX } from './xpay.js';
import CardTile from '../cards/CardTile.vue';
import DrawnCard from '../cards/DrawnCard.vue';
import AbilityCard from '../cards/AbilityCard.vue';
import CardZoom from '../cards/CardZoom.vue';
import { askCard, lookUnder } from './matchView.js';
import { FAN_MAX, galleryGroups, pickFromStack, unpickFromStack } from './gallery.js';
import { isFullOrder, startOrder, moveItem, nudge, dropIndex, placeLabel } from './arrange.js';

// Every question Forge asks, in one Arena-style frame: the board dims, a title and one line of
// instruction at the top, the source card at the right, "View Battlefield" at the top right, and
// the confirm button at the bottom. Inside it: cards as a fan (more than a fan holds, such as a
// library search, as a scrolling gallery grouped by type with a filter), surveil and scry as two zones to
// sort cards into, cards to put in order as a row to drag into order, short questions as buttons named for their options, long lists with a filter.

// A page watching an LLM player's seat leaves the questions to that player. Setup questions (outside
// a game: Forge's dialogs for Sealed, drafts, Planar Conquest) are the admin's page's whatever the last
// game's seats were.
// Sideboarding has a screen of its own (SideboardDialog).
const ask = computed(() => isWatching() && !store.asks[0]?.setup || store.asks[0]?.kind === 'sideboard' ? undefined : store.asks[0]);
const picks = ref([]);
const amounts = ref([]);
const text = ref('');
const filter = ref('');
const hidden = ref(false);
const dragging = ref(null);
const arranged = ref([]);
watch(ask, a => {
  picks.value = [];
  arranged.value = isFullOrder(a, FAN_MAX) ? startOrder(a) : [];
  // Combat damage starts on a split Forge accepts (lethal to each blocker, the rest onward), and an
  // "at least 1 each" division on 1 each; anything else starts empty.
  amounts.value = a?.kind === 'assign' && (a.rules?.combat || a.rules?.atLeastOne) ? suggest(a) : a?.options ? a.options.map(() => 0) : [];
  text.value = a?.initial ?? '';
  filter.value = '';
  hidden.value = false;
}, { immediate: true });

// The board's copy of an option's card if it's face up there, else the copy the question carries.
const optCard = o => {
  if (!o.ref?.startsWith('card:')) return null;
  const c = cardsById.value.get(+o.ref.slice(5));
  return c && !c.hidden ? c : o.card ?? c ?? null;
};
// Right-click a card here to see it large, as on the board (MatchScreen's zoom).
const zoomed = ref(null);
function enlarge(el) {
  const c = askCard(+el.dataset.card, ask.value ?? { options: zoneCards.value.map(x => ({ card: x.card })) }, o => o.card && !o.ref ? o.card : optCard(o) ?? o.ability?.source ?? null, source.value);
  if (c) zoomed.value = lookUnder(c);
  return !!c;
}
function onContext(e) {
  const el = e.target.closest('[data-card]');
  if (el && enlarge(el)) e.preventDefault();
}
// A touch screen has no right-click, and iOS Safari fires no contextmenu on a long press: holding a
// card still for half a second enlarges it. The click that ends that press doesn't pick the card.
let pressTimer = 0, pressAt = null, swallow = false;
function pressDown(e) {
  swallow = false;
  if (e.pointerType !== 'touch') return;
  const el = e.target.closest('[data-card]');
  if (!el) return;
  pressAt = [e.clientX, e.clientY];
  clearTimeout(pressTimer);
  pressTimer = setTimeout(() => { pressAt = null; if (enlarge(el)) swallow = true; }, 500);
}
function pressMove(e) { if (pressAt && Math.hypot(e.clientX - pressAt[0], e.clientY - pressAt[1]) > 10) pressEnd(); }
function pressEnd() { clearTimeout(pressTimer); pressAt = null; }
function swallowClick(e) { if (swallow) { swallow = false; e.stopPropagation(); e.preventDefault(); } }
watch(ask, () => { zoomed.value = null; });
const anyCards = computed(() => ask.value?.options?.some(o => optCard(o)) ?? false);
const single = computed(() => ask.value && ask.value.max === 1 && ask.value.kind !== 'order');
const total = computed(() => amounts.value.reduce((s, n) => s + n, 0));
// What's wrong with the amounts as they stand, by the rules the server will check them against.
const assignProblem = computed(() => ask.value?.kind === 'assign' ? problem(ask.value, amounts.value) : '');
const combatAssign = computed(() => !!ask.value?.rules?.combat);

// Forge's one-card surveil and scry come as a prompt with two buttons, not a question.
const ZONE_PROMPTS = { 'Library|Graveyard': 'surveil', 'Top|Bottom': 'scry' };
const promptZones = computed(() => {
  const p = store.prompt;
  if (ask.value || input.value !== 'InputConfirm' || !p?.card || !p.okEnabled) return null;
  return ZONE_PROMPTS[`${p.ok}|${p.cancel}`] ?? null;
});

// Which mode the frame is in.
const mode = computed(() => {
  const a = ask.value;
  if (!a) return promptZones.value ? 'zones' : null;
  if (a.purpose === 'surveil' || a.purpose === 'scry') return 'zones';
  if (isFullOrder(a, FAN_MAX)) return 'arrange';
  if (a.kind === 'assign') return 'assign';
  if (a.kind === 'input' && !a.options) return 'input';
  if (a.purpose === 'x') return 'x';
  if (anyCards.value) return a.options.filter(o => optCard(o)).length > FAN_MAX ? 'gallery' : 'fan';
  if ((a.kind === 'confirm' || a.kind === 'option' || (a.kind === 'input' && a.options)) && a.options.length <= 4) return 'buttons';
  return 'list';
});
const purpose = computed(() => ask.value?.purpose ?? promptZones.value);

const ZONES = {
  surveil: { title: 'Surveil', sub: 'Drag cards to put them on the top of your library or into your graveyard. If you keep more than one, you put them in order next.', away: 'Graveyard', keep: 'Library' },
  scry: { title: 'Scry', sub: 'Drag cards to put them on the top or the bottom of your library. If you keep more than one on top, you put them in order next.', away: 'Bottom of library', keep: 'Top of library' },
};
const SHORT = 60;
const title = computed(() => {
  const a = ask.value;
  if (mode.value === 'zones') return ZONES[purpose.value].title;
  if (a.kind === 'assign') return a.source ? 'Assign damage' : 'Divide';
  if (a.purpose === 'libraryTop') return 'Top of library';
  if (a.kind === 'order') return 'Put in order';
  if (a.kind === 'reveal') return 'Look';
  if (a.kind === 'input' && !a.options) return 'Enter a value';
  if ((a.kind === 'confirm' || a.kind === 'option') && a.message && a.message.length <= SHORT && !a.message.includes('\n')) return a.message;
  if (single.value && anyCards.value) return 'Choose One';
  return 'Choose';
});
const sub = computed(() => {
  const a = ask.value;
  if (mode.value === 'zones') return ZONES[purpose.value].sub;
  if (a.purpose === 'libraryTop') return 'Drag the cards into order, or use the arrows. The card on the left goes on top of your library.';
  if (mode.value === 'arrange') return `${a.message ? `${a.message}. ` : ''}Drag the cards into order, or use the arrows. The one on the left is first.`;
  if (title.value === a.message) return '';
  if (a.purpose === 'x') return `${a.message}. Pick or enter an amount and Forge pays it for you${canCountX(a) ? ', or pay X manually: tap and count it out yourself' : ''}.`;
  return a.message ?? '';
});
const countNote = computed(() => {
  const a = ask.value;
  if (!a || a.kind === 'assign' || a.kind === 'reveal' || mode.value === 'zones' || mode.value === 'arrange' || !(a.max > 1)) return '';
  return `${picks.value.length} of ${a.min === a.max ? a.max : `${a.min}–${a.max}`} chosen`;
});
const source = computed(() => {
  if (mode.value === 'zones' && !ask.value) return null;
  // Forge often doesn't say which card is asking; the spell resolving is the top of the stack.
  const c = ask.value?.source || ask.value?.card || game.value?.stack?.[0]?.source;
  return c && !c.hidden ? c : null;
});

// ---------- Picking ----------
function toggle(o) {
  const a = ask.value;
  if (a.kind === 'reveal') return;
  const i = picks.value.indexOf(o.i);
  if (i >= 0) { picks.value.splice(i, 1); return; }
  if (single.value) { picks.value = [o.i]; return; }
  if (picks.value.length < a.max) picks.value.push(o.i);
}
function submit() {
  const a = ask.value;
  if (!a) return;
  if (a.kind === 'assign') answer(a.id, amounts.value);
  else if (a.kind === 'reveal') answer(a.id, []);
  else if (a.kind === 'input' && !a.options) answer(a.id, text.value);
  else if (mode.value === 'arrange') answer(a.id, arranged.value);
  else answer(a.id, picks.value);
}
function choose(o) { const a = ask.value; if (a.kind === 'input') answer(a.id, o.label); else answer(a.id, [o.i]); }
function fill() { amounts.value = suggest(ask.value); }
function later() { answer(ask.value.id, 'skip'); }
const canSubmit = computed(() => {
  const a = ask.value; if (!a) return false;
  if (a.kind === 'assign') return !assignProblem.value;
  if (a.kind === 'reveal' || a.kind === 'input' || mode.value === 'arrange') return true;
  return picks.value.length >= a.min && picks.value.length <= a.max;
});
const submitLabel = computed(() => {
  const a = ask.value;
  if (!a) return 'Done';
  if (a.kind === 'reveal') return 'OK';
  if (a.kind === 'order' || a.kind === 'assign' || mode.value === 'zones') return 'Done';
  if (a.kind === 'input' && !a.options) return 'Submit';
  return `Submit ${picks.value.length}`;
});
// Amounts of mana to pay: those the seat can afford first (numbers.js), the rest on request.
const showAllNumbers = ref(false);
watch(() => ask.value?.id, () => { showAllNumbers.value = false; });
const payable = computed(() => payableOptions(ask.value, showAllNumbers.value));
const most = computed(() => maxPayable(ask.value));
// The X form (xpay.js): 0 to 3 where you can pay them, a box with a stepper (>> fills in the most worth paying), and Manual.
const typed = ref('');
watch(() => ask.value?.id, () => { typed.value = ''; });
const typedPick = computed(() => typedAnswer(ask.value, typed.value));
function payTyped() { if (typedPick.value) answer(ask.value.id, typedPick.value); }
function step(how) { typed.value = stepX(ask.value, typed.value, how, most.value?.n ?? null); }
const maxTitle = computed(() => {
  const m = most.value;
  if (!m) return 'The most you can pay isn\'t known for this spell';
  return m.capped ? `${m.n}: the most worth paying. You can pay ${ask.value.affordable}, but more gains this card nothing` : `${m.n}: the most you can pay now, with your untapped mana and the mana floating`;
});
const xListed = computed(() => xAmounts(ask.value));
function countManually() { countX(ask.value); }
function cancelCast() { answer(ask.value.id, []); } // no X: Forge cancels the cast
const listOptions = computed(() => {
  const f = filter.value.trim().toLowerCase();
  const opts = payable.value.options;
  return f ? opts.filter(o => o.label.toLowerCase().includes(f)) : opts;
});

// ---------- Fan ----------
function fanStyle(k, n) {
  const mid = (n - 1) / 2, spread = Math.min(6, 40 / Math.max(n, 1));
  return { '--rot': `${(k - mid) * spread}deg`, '--lift': `${Math.abs(k - mid) * Math.min(10, 60 / n)}px`, zIndex: k + 1 };
}

// Cards Forge shows beside the question (a search shows the whole library). The gallery shows its
// own cards, so they aren't repeated beside it.
const revealed = computed(() => {
  const r = ask.value?.revealed ?? [];
  if (mode.value !== 'gallery') return r;
  const shown = new Set(galleryItems.value.map(x => x.card.id));
  return r.filter(c => !shown.has(c.id));
});

// ---------- Gallery ----------
// Identical cards share a tile with a count; putting cards in order needs each copy on its own.
const galleryItems = computed(() => (ask.value?.options ?? []).map(o => ({ i: o.i, card: optCard(o) })).filter(x => x.card));
const groups = computed(() => mode.value === 'gallery' ? galleryGroups(galleryItems.value, { filter: filter.value, stack: ask.value.kind !== 'order' }) : []);
const shownCount = computed(() => groups.value.reduce((n, g) => n + g.stacks.reduce((m, s) => m + s.is.length, 0), 0));
const galleryText = computed(() => mode.value === 'gallery' ? ask.value.options.filter(o => !optCard(o)) : []);
const taken = st => st.is.filter(i => picks.value.includes(i)).length;
function clickStack(st) {
  const a = ask.value;
  if (a.kind === 'reveal') return;
  picks.value = pickFromStack(st, picks.value, a.max, single.value);
}
function unpick(st) { picks.value = unpickFromStack(st, picks.value); }

// ---------- Zones (surveil, scry) ----------
// From a question: picked cards go "away" (graveyard or bottom). From a one-card prompt: OK keeps it.
const zoneCards = computed(() => {
  if (ask.value) return ask.value.options.map(o => ({ o, card: optCard(o) })).filter(x => x.card);
  return store.prompt?.card ? [{ o: { i: 0 }, card: store.prompt.card }] : [];
});
const awayOne = ref(false);
watch(() => store.prompt?.card?.id, () => { awayOne.value = false; });
const isAway = x => ask.value ? picks.value.includes(x.o.i) : awayOne.value;
function moveTo(x, away) {
  if (!ask.value) { awayOne.value = away; return; }
  const i = picks.value.indexOf(x.o.i);
  if (away && i < 0) picks.value.push(x.o.i);
  if (!away && i >= 0) picks.value.splice(i, 1);
}
// Pointer drag: the card follows the pointer and drops on the zone it's released over. A press
// without movement counts as a click and moves the card to the other zone.
let drag = null;
function down(e, x, away) {
  if (e.button !== 0) return;
  const el = e.currentTarget;
  drag = { x, away, el, sx: e.clientX, sy: e.clientY, moved: false };
  el.setPointerCapture(e.pointerId);
}
// A click that no pointer made (its detail is 0): the controller UI presses cards this way.
function clicked(e, x, away) { if (e.detail === 0) moveTo(x, !away); }
function move(e) {
  if (!drag) return;
  const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
  if (!drag.moved && Math.hypot(dx, dy) < 6) return;
  drag.moved = true;
  dragging.value = drag.x;
  drag.el.style.transform = `translate(${dx}px, ${dy}px) rotate(${dx / 40}deg)`;
  drag.el.style.zIndex = 20;
}
function up(e) {
  if (!drag) return;
  const d = drag; drag = null; dragging.value = null;
  d.el.style.transform = ''; d.el.style.zIndex = '';
  // A press without movement moves the card, unless it was the long press that enlarged it.
  if (!d.moved) { if (!swallow) moveTo(d.x, !d.away); return; }
  d.el.style.visibility = 'hidden';
  const zone = document.elementFromPoint(e.clientX, e.clientY)?.closest('.zone');
  d.el.style.visibility = '';
  if (zone) moveTo(d.x, zone.classList.contains('away'));
}
function zonesDone() {
  if (ask.value) { submit(); return; }
  press(awayOne.value ? 'cancel' : 'ok');
}
const zoneLabels = computed(() => ZONES[purpose.value] ?? ZONES.surveil);

// ---------- Arrange (cards in order) ----------
// arranged holds option indexes, left (first, or the top of the library) to right. Dragging a card
// moves it into place as the pointer passes the others; the arrows move it one place.
const arrangeRow = ref(null);
const byIndex = computed(() => new Map((ask.value?.options ?? []).map(o => [o.i, o])));
const libraryTop = computed(() => ask.value?.purpose === 'libraryTop');
const lifted = ref(null);
let arrDrag = null;
function arrDown(e, i) {
  if (e.button !== 0 || e.target.closest('button')) return;
  arrDrag = { i, sx: e.clientX, moved: false };
  window.addEventListener('pointermove', arrMove);
  window.addEventListener('pointerup', arrUp);
  window.addEventListener('pointercancel', arrUp);
}
function arrMove(e) {
  if (!arrDrag) return;
  if (!arrDrag.moved && Math.abs(e.clientX - arrDrag.sx) < 6) return;
  arrDrag.moved = true;
  lifted.value = arrDrag.i;
  const els = [...(arrangeRow.value?.$el ?? arrangeRow.value)?.children ?? []];
  const centres = els.filter(el => +el.dataset.i !== arrDrag.i).map(el => { const r = el.getBoundingClientRect(); return r.left + r.width / 2; });
  const from = arranged.value.indexOf(arrDrag.i), to = dropIndex(centres, e.clientX);
  if (from !== to) arranged.value = moveItem(arranged.value, from, to);
}
function arrUp() {
  arrDrag = null; lifted.value = null;
  window.removeEventListener('pointermove', arrMove);
  window.removeEventListener('pointerup', arrUp);
  window.removeEventListener('pointercancel', arrUp);
}
function arrNudge(i, dir) { arranged.value = nudge(arranged.value, arranged.value.indexOf(i), dir); }

// hideX: the mobile view draws a spell's X in its own sheet (mobile/MobileXSheet.vue).
const props = defineProps({ hideX: Boolean });
const open = computed(() => !!mode.value && !hidden.value && !(props.hideX && mode.value === 'x'));
</script>

<template>
  <div v-if="open" class="askframe" :class="'m-' + mode" @contextmenu="onContext"
    @pointerdown="pressDown" @pointermove="pressMove" @pointerup="pressEnd" @pointercancel="pressEnd" @click.capture="swallowClick">
    <CardZoom v-if="zoomed" :card="zoomed" @close="zoomed = null" />
    <header class="asktop">
      <h1>{{ title }}</h1>
      <p v-if="sub || countNote">{{ sub }}<template v-if="sub && countNote"> · </template>{{ countNote }}</p>
      <!-- The server turned the last answer down and is asking again. -->
      <p v-if="ask?.error" class="askerror">{{ ask.error }}</p>
    </header>
    <button class="viewbf" @click="hidden = true">View Battlefield</button>
    <aside v-if="source" class="asksource">
      <DrawnCard v-if="source.artOnly" :card="source" />
      <img v-else-if="fullImage(source)" :src="fullImage(source)" alt="">
      <div v-else class="nameplate"><b>{{ source.name }}</b><br>{{ source.text }}</div>
    </aside>

    <div v-if="revealed.length" class="askrevealed"><CardTile v-for="c in revealed" :key="c.id" :card="c" plain /></div>

    <!-- Surveil and scry: two zones -->
    <div v-if="mode === 'zones'" class="zones">
      <div v-for="away in [true, false]" :key="String(away)" class="zone" :class="{ away, over: dragging }">
        <h3>{{ away ? zoneLabels.away : zoneLabels.keep }}</h3>
        <div class="zonecards">
          <div v-for="x in zoneCards.filter(x => isAway(x) === away)" :key="x.card.id" class="zonecard"
            :title="`Drag, or click to move to ${away ? zoneLabels.keep : zoneLabels.away}`"
            @pointerdown="down($event, x, away)" @pointermove="move" @pointerup="up" @pointercancel="up" @click="clicked($event, x, away)">
            <CardTile :card="x.card" plain />
          </div>
        </div>
      </div>
    </div>

    <!-- Every option in order: a row to drag into order, left first -->
    <div v-else-if="mode === 'arrange'" class="arrange" :style="{ '--n': arranged.length }">
      <div class="arrends"><span>{{ libraryTop ? 'Top of library' : 'First' }}</span><span>{{ libraryTop ? 'Deeper' : 'Last' }}</span></div>
      <TransitionGroup ref="arrangeRow" tag="div" name="arr" class="arrrow">
        <div v-for="(i, k) in arranged" :key="i" :data-i="i" class="arrcard" :class="{ lifted: lifted === i, text: !optCard(byIndex.get(i)) && !byIndex.get(i).ability }"
          title="Drag to move; right-click to see it large" @pointerdown="arrDown($event, i)">
          <span class="arrplace" :class="{ top: k === 0 }">{{ placeLabel(k, libraryTop) }}</span>
          <CardTile v-if="optCard(byIndex.get(i))" :card="optCard(byIndex.get(i))" plain />
          <!-- A trigger to put in order: drawn as it will look on the stack (a spell's own ability as its card). -->
          <CardTile v-else-if="byIndex.get(i).ability?.spell && byIndex.get(i).ability.source" :card="byIndex.get(i).ability.source" plain />
          <AbilityCard v-else-if="byIndex.get(i).ability" class="card" :data-card="byIndex.get(i).ability.source?.id" :source="byIndex.get(i).ability.source" :text="byIndex.get(i).ability.text" />
          <div v-else class="arrlabel">{{ byIndex.get(i).label }}</div>
          <div class="arrnudge">
            <button class="ctxbtn" :disabled="k === 0" :title="libraryTop ? 'Toward the top' : 'Earlier'" @click="arrNudge(i, -1)">‹</button>
            <button class="ctxbtn" :disabled="k === arranged.length - 1" :title="libraryTop ? 'Deeper' : 'Later'" @click="arrNudge(i, 1)">›</button>
          </div>
        </div>
      </TransitionGroup>
    </div>

    <!-- Cards to choose from, as a fan -->
    <div v-else-if="mode === 'fan'" class="askfan">
      <div v-for="(o, k) in ask.options" :key="o.i" class="fancard" :class="{ picked: picks.includes(o.i), reveal: ask.kind === 'reveal' }"
        :style="fanStyle(k, ask.options.length)" @click="optCard(o) ? toggle(o) : null">
        <span v-if="ask.kind === 'order' && picks.includes(o.i)" class="order">{{ picks.indexOf(o.i) + 1 }}</span>
        <CardTile v-if="optCard(o)" :card="optCard(o)" plain />
        <button v-else :class="{ on: picks.includes(o.i) }" @click="toggle(o)">{{ o.label }}</button>
      </div>
    </div>

    <!-- More cards than a fan holds: a gallery that scrolls, grouped by type, with a filter -->
    <div v-else-if="mode === 'gallery'" class="askgallery">
      <div class="galbar">
        <input v-model="filter" class="filter" placeholder="Filter by name, type or text" autofocus>
        <span class="galshown">{{ filter.trim() ? `${shownCount} of ${galleryItems.length}` : galleryItems.length }} cards</span>
        <button v-if="picks.length && ask.kind !== 'reveal'" class="ctxbtn" @click="picks = []">Clear choices</button>
      </div>
      <div class="galscroll">
        <section v-for="g in groups" :key="g.label" class="galgroup">
          <h3>{{ g.label }} <small>{{ g.stacks.reduce((n, s) => n + s.is.length, 0) }}</small></h3>
          <div class="galgrid">
            <div v-for="s in g.stacks" :key="s.key" class="galcard" :class="{ picked: taken(s), reveal: ask.kind === 'reveal' }"
              :title="s.is.length > 1 && ask.kind !== 'reveal' ? 'Click to take a copy; right-click to see it large' : ''" @click="clickStack(s)">
              <CardTile :card="s.card" plain />
              <span v-if="s.is.length > 1" class="galcount">×{{ s.is.length }}</span>
              <span v-if="ask.kind === 'order' && taken(s)" class="order">{{ picks.indexOf(s.is[0]) + 1 }}</span>
              <span v-else-if="taken(s) && s.is.length > 1" class="galtaken">{{ taken(s) }} taken</span>
              <button v-if="taken(s) && s.is.length > 1" class="galminus" title="Put one back" @click.stop="unpick(s)">−</button>
            </div>
          </div>
        </section>
        <div v-if="!groups.length" class="mempty">No card fits “{{ filter }}”.</div>
        <div v-if="galleryText.length" class="optlist galtext">
          <button v-for="o in galleryText" :key="o.i" :class="{ on: picks.includes(o.i) }" @click="toggle(o)">{{ o.label }}</button>
        </div>
      </div>
    </div>

    <!-- Short questions: one button per option -->
    <div v-else-if="mode === 'buttons'" class="askbuttons">
      <button v-for="(o, k) in ask.options" :key="o.i" class="optbtn" :class="{ first: k === 0 }" @click="choose(o)">{{ o.label }}</button>
    </div>

    <div v-else-if="mode === 'assign'" class="askpanel assign">
      <div class="sub" :class="{ bad: assignProblem && total === ask.amount }">{{ assignProblem || 'All assigned.' }}</div>
      <div v-for="(o, k) in ask.options" :key="o.i" class="rowx">
        <CardTile v-if="optCard(o)" :card="optCard(o)" plain style="--ch:90px" />
        <span style="flex:1">{{ o.label }}
          <small v-if="combatAssign && o.lethal != null" class="lethal" :class="{ met: amounts[k] >= o.lethal }">lethal: {{ o.lethal }}</small>
          <small v-else-if="o.max != null && o.max < ask.amount" class="lethal">at most {{ o.max }}</small>
        </span>
        <button @click="amounts[k] = Math.max(0, amounts[k] - 1)">−</button><b>{{ amounts[k] }}</b><button :disabled="!canAdd(ask, amounts, k)" @click="amounts[k]++">+</button>
      </div>
    </div>

    <!-- A spell's X: the amounts you can pay, Max, any amount, and Manual (xpay.js) -->
    <div v-else-if="mode === 'x'" class="askpanel xform">
      <div class="optlist">
        <button v-for="o in xListed" :key="o.i" @click="choose(o)">{{ o.label }}</button>
      </div>
      <form class="xstepper" @submit.prevent="payTyped">
        <button type="button" class="ctxbtn" :title="`X = ${ask.numbers?.min ?? 0}`" @click="step('min')">«</button>
        <button type="button" class="ctxbtn" title="One less" @click="step('down')">‹</button>
        <input v-model="typed" inputmode="numeric" placeholder="X" aria-label="X">
        <button type="button" class="ctxbtn" title="One more" @click="step('up')">›</button>
        <button type="button" class="ctxbtn" :disabled="!most" :title="maxTitle" @click="step('max')">»</button>
      </form>
      <!-- »'s reason in words, for the mobile view, which has no tooltips (hidden on the desktop). -->
      <small v-if="most" class="xmaxnote">» {{ maxTitle }}</small>
      <button v-if="canCountX(ask)" class="xmanual" title="Cancel the cast for now, tap for mana and pick the mana to pay with, then press Pay" @click="countManually">Pay X manually</button>
    </div>

    <div v-else-if="mode === 'input'" class="askpanel"><input v-model="text" :type="ask.numeric ? 'number' : 'text'" autofocus @keydown.enter="submit"></div>

    <div v-else-if="mode === 'list'" class="askpanel">
      <input v-if="payable.options.length > 8" v-model="filter" class="filter" placeholder="Filter" autofocus>
      <div class="optlist">
        <button v-for="o in listOptions" :key="o.i" :class="{ on: picks.includes(o.i) }" @click="ask.kind === 'input' ? choose(o) : toggle(o)">
          <template v-if="ask.kind === 'order' && picks.includes(o.i)">{{ picks.indexOf(o.i) + 1 }}. </template>{{ o.label }}
        </button>
      </div>
      <button v-if="most" class="ctxbtn more" title="The most you can pay now, with your untapped mana and the mana floating" @click="choose(most)">Max: {{ most.n }}</button>
      <button v-if="payable.hidden" class="ctxbtn more" :title="`You can pay up to ${ask.affordable} now`" @click="showAllNumbers = true">Show more than you can pay ({{ payable.hidden }})</button>
    </div>

    <footer class="askfoot">
      <!-- A setup question's Cancel gives up the setup; during a draft that is the whole draft, and a reveal has nothing to cancel. -->
      <button v-if="ask?.setup && !(store.screen === 'draft' && ask.kind === 'reveal')" class="ctxbtn" @click="cancelSetup">{{ store.screen === 'draft' ? 'Stop the draft' : 'Cancel' }}</button>
      <button v-if="mode === 'assign' && ask.maySkip" class="ctxbtn" title="Assign another creature's damage first" @click="later">Decide later</button>
      <button v-if="mode === 'assign'" class="ctxbtn" @click="fill">{{ combatAssign ? 'Auto' : 'Even split' }}</button>
      <button v-if="mode === 'x'" class="ctxbtn" title="Don't cast the spell" @click="cancelCast">Cancel</button>
      <button v-if="mode === 'x'" class="passbtn" :disabled="!typedPick" @click="payTyped"><span class="lbl">{{ typedPick ? `Pay ${typed.trim()}` : 'Pay' }}</span></button>
      <button v-if="mode === 'zones'" class="passbtn" @click="zonesDone"><span class="lbl">Done</span></button>
      <button v-else-if="mode !== 'buttons' && mode !== 'x'" class="passbtn" :disabled="!canSubmit" @click="submit"><span class="lbl">{{ submitLabel }}</span></button>
    </footer>
  </div>
  <button v-else-if="mode && !(hideX && mode === 'x')" class="primary backtoask" @click="hidden = false">Back to the question</button>
</template>
