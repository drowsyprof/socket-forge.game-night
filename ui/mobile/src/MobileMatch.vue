<script setup>
import { alwaysPass, click, clickCard, clickPlayer, clickStackItem, concede as concedeGame, undo as undoAction } from '../../shared/src/game/seatActions.js';
import BangRole from '../../shared/src/modes/BangRole.vue';
import { ROLES, bangOf, roleOf, roleName } from '../../shared/src/modes/bang.js';
import ChatPanel from '../../shared/src/chat/ChatPanel.vue';
import ChatBubbles from '../../shared/src/chat/ChatBubbles.vue';
import { unread } from '../../shared/src/chat/chat.js';
// The match on the mobile view, held upright. One other player's board at the top, as in a 1v1
// game, with chips to switch whose (oneBoard.js); the combat lane, the stack and Forge's instruction in
// the middle; your board, your hand and the pass button at the bottom.
// A tap on any card zooms it, with a button for what it can do now. Holding a card lifts it, and
// dropping it plays it, targets with it, attacks or blocks (gestures.js, lift.js).
import { ref, computed, watch } from 'vue';
import { store } from '../../shared/src/store.js';
import { press, playSeat, endGame } from '../../shared/src/game/match.js';
import { savePersonal, saveSettings } from '../../shared/src/app/actions.js';
import { fullImage } from '../../shared/src/cards/images.js';
import { DEFAULT_STOPS } from '../../shared/src/app/settings.js';
import { game, me, players, teammates, cardsById, input, targetSet, chosenSet, actionableSet, selection, blockPick, blockOn, combatRole, commanderDamage, commanderTax, PHASES, PHASE_NAME } from '../../shared/src/game/game.js';
import { caption, castingCard, aiming, reminders as remindersFor, lookUnder, keepLabel, keepNote } from '../../shared/src/game/matchView.js';
import { seatOrder } from '../../shared/src/game/layout.js';
import { attachmentsByHost } from '../../shared/src/game/grouping.js';
import { passNow, pauseAutopass, yieldUntil } from '../../shared/src/game/priority.js';
import { autoYieldControl, canYieldTo, yieldsTo } from '../../shared/src/game/yields.js';
import { watching, mySeat, waitingFor as seatsToJoin, programLabel } from '../../shared/src/game/seats.js';
import { leads } from '../../shared/src/lobby/lobbies.js';
import { backdrop } from '../../shared/src/game/scene.js';
import { canLeave } from '../../shared/src/adventure/adventure.js';
import { goalLine, paragraphs } from '../../shared/src/puzzles/puzzles.js';
import { rulesCards, pieceLabel } from '../../shared/src/lobby/variants.js';
import { waitingLabel } from '../../shared/src/game/exiled.js';
import { sfx } from '../../shared/src/app/sound.js';
import { diff } from '../../shared/src/game/events.js';
import { switchUi } from '../../shared/src/app/uiMode.js';
import { boardOrder, followBoard, chipState, playerCounters, badge, stackTargets, laneGroups } from '../../shared/src/game/oneBoard.js';
import { actionLabel, actingCard } from '../../shared/src/game/cardAction.js';
import { dropAction, tapPays, liftable } from './gestures.js';
import { useLift, isGhostClick } from './lift.js';
import { mobilePrefs, stepSize } from './prefs.js';
import CardTile from '../../shared/src/cards/CardTile.vue';
import DrawnCard from '../../shared/src/cards/DrawnCard.vue';
import AbilityCard from '../../shared/src/cards/AbilityCard.vue';
import PassButton from '../../shared/src/game/PassButton.vue';
import GameEnd from '../../shared/src/game/GameEnd.vue';
import GamePlayers from '../../shared/src/lobby/GamePlayers.vue';
import SceneChoice from '../../shared/src/lobby/SceneChoice.vue';
import ModeNotes from '../../shared/src/modes/ModeNotes.vue';
import DiceRoll from '../../shared/src/game/DiceRoll.vue';
import MobileBoard from './MobileBoard.vue';

// ---------- Whose board is shown ----------
const others = computed(() => seatOrder(players.value, me.value?.id));
const order = computed(() => boardOrder(others.value, new Set(teammates.value.map(t => t.id))));
const focus = ref(null);
watch(game, (g, prev) => { focus.value = followBoard(focus.value, order.value, prev, g, me.value?.id); }, { immediate: true });
const shown = computed(() => order.value.find(p => p.id === focus.value?.id) ?? null);
function pick(p) { focus.value = { id: p.id, pinned: true }; }
// A chip shows that player's board; a tap on the chip already shown targets the player, when the
// prompt can pick them (as a click on the desktop's portrait does). Attacking goes by dragging.
function chipTap(p) {
  if (focus.value?.id === p.id && !watchingSeat.value && input.value !== 'InputAttack' && targetSet.value.has('player:' + p.id)) {
    pauseAutopass(); clickPlayer(p.id); return;
  }
  pick(p);
}
function meTap() {
  if (!watchingSeat.value && me.value && input.value !== 'InputAttack' && targetSet.value.has('player:' + me.value.id)) { pauseAutopass(); clickPlayer(me.value.id); }
}
const isMate = p => teammates.value.some(t => t.id === p.id);
const chip = p => chipState(p, { focusId: focus.value?.id, targets: targetSet.value, activePlayer: game.value?.activePlayer });
// What a chip says beside the name: who plays the seat, the format's role, commander damage taken.
const kindOf = p => (p.ai ? 'Forge AI' : programLabel(store.table, p));
const bang = computed(() => bangOf(store.mode.notes));
const roleTag = p => { const role = roleOf(bang.value, p.id); return role ? `${ROLES[role].badge} ${roleName(role)}` : null; };
const tagsOf = p => [roleTag(p), badge(p).tag, p.archenemy ? 'Archenemy' : null, kindOf(p)].filter(Boolean).join(' · ');
const cmdDmg = p => commanderDamage(p).filter(d => d.n > 0);
const deciding = p => !p.lost && !!(p.waiting || p.priority);
// Floating life changes over a chip and over your own life, as the desktop's portraits show them.
const deltas = ref([]);
let deltaKey = 0;
watch(() => [store.game, Object.fromEntries(players.value.map(p => [p.id, badge(p).n]))], ([no, now], before) => {
  if (!before || before[0] !== no) return;
  for (const [id, n] of Object.entries(now)) {
    const o = before[1][id];
    if (o == null || o === n) continue;
    const key = ++deltaKey;
    deltas.value.push({ key, id: +id, n: n - o });
    setTimeout(() => { deltas.value = deltas.value.filter(d => d.key !== key); }, 1600);
  }
});
const deltasOf = id => deltas.value.filter(d => d.id === id);

// ---------- Board sizes ----------
// One board can take the room of both; the other folds to its pile bar.
const expanded = ref(null);   // 'top' | 'mine' | null
const sizeStyle = computed(() => ({ '--ch': mobilePrefs.cardH + 'px', '--chs': mobilePrefs.cardH * 0.6 + 'px', '--chh': Math.round(mobilePrefs.cardH * 1.6) + 'px' }));
function resize(dir) { mobilePrefs.cardH = stepSize(mobilePrefs.cardH, dir); }

// ---------- The game ----------
const watchingSeat = computed(() => watching(store.table, playSeat()));
const seatName = computed(() => mySeat(store.table, playSeat())?.name ?? 'the game');
const waiting = computed(() => seatsToJoin(store.table, playSeat()));
const prompt = computed(() => store.prompt);
const hand = computed(() => me.value?.zones.Hand ?? []);
const stack = computed(() => game.value?.stack ?? []);
const casting = computed(() => castingCard(prompt.value));
const mulligan = computed(() => ['InputConfirmMulligan', 'InputLondonMulligan'].includes(input.value) && hand.value.length > 0);
const peek = ref(false);
watch(() => store.game, () => { peek.value = false; });
const bannerText = computed(() => {
  const x = prompt.value;
  if (!x || !x.message || !input.value || input.value === 'InputPassPriority' || mulligan.value || store.asks.length) return null;
  const picked = blockPick.picking != null ? cardsById.value.get(blockPick.picking) : null;
  if (picked && input.value === 'InputBlock') return { main: 'Drop it on an attacker to block it.', sub: `Blocking with ${picked.name}.` };
  return caption(input.value, x.message, game.value?.selection);
});
// Forge's text under the instruction is folded to two lines, so it doesn't push the boards away; a tap opens it.
const promptOpen = ref(false);
watch(() => prompt.value?.seq, () => { promptOpen.value = false; });
const laneAttached = computed(() => attachmentsByHost(game.value?.players ?? []));
const ourSide = computed(() => new Set([me.value?.id, ...teammates.value.map(t => t.id)]));
const lane = computed(() => (game.value?.combat?.attackers ?? []).map(a => {
  const blockers = a.blockers.map(b => cardsById.value.get(b)).filter(Boolean);
  return { attacker: cardsById.value.get(a.card), blockers, defender: a.defender, ours: ourSide.value.has(cardsById.value.get(a.card)?.controller) };
}).filter(x => x.attacker));
// Identical attackers at the same defender share a pair with a count, so a big attack stays short.
const laneShown = computed(() => laneGroups(lane.value, laneAttached.value));
const defenderName = d => {
  if (!d) return '';
  const [kind, id] = d.split(':');
  if (kind === 'player') return +id === me.value?.id ? 'you' : players.value.find(p => p.id === +id)?.name ?? '';
  return cardsById.value.get(+id)?.name ?? '';
};
const controllerName = id => id === me.value?.id ? 'You' : players.value.find(p => p.id === id)?.name;
// A spell's name on the stack: your own face-down spell by its front, anyone else's as a face-down spell.
const cardName = c => (c ? lookUnder(c).name : '') || (c?.faceDown ? 'Face-down spell' : '');
const targetsOf = s => stackTargets(s, { cards: cardsById.value, players: players.value, stack: stack.value, meId: me.value?.id });

// ---------- Touch: tap to zoom, hold and drag to act ----------
const zoomId = ref(null);        // a card id, looked up afresh with every state
const zoomStatic = ref(null);    // or a card that isn't in cardsById (a stack item's source, a prompt's card)
const zoomed = computed(() => {
  const c = zoomId.value != null ? cardsById.value.get(zoomId.value) ?? (casting.value?.id === zoomId.value ? casting.value : null) : zoomStatic.value;
  return c ? lookUnder(c) : null;
});
let zoomedAt = null;
function zoom(id) { zoomStatic.value = null; zoomId.value = id; zoomedAt = performance.now(); }
function zoomCard(c) { zoomId.value = null; zoomStatic.value = c; zoomedAt = performance.now(); }
function closeZoom() { zoomId.value = null; zoomStatic.value = null; }
// A tap outside the zoom's buttons closes it, but not the click the opening tap sends after it (lift.js isGhostClick).
function dismissZoom() { if (!isGhostClick(zoomedAt, performance.now())) closeZoom(); }
const manaSet = computed(() => new Set(selection.value.mana ?? []));
const sel = () => ({
  input: input.value, targets: targetSet.value, chosen: chosenSet.value, actionable: actionableSet.value,
  attackers: combatRole.value.attackers, picking: blockPick.picking, mana: manaSet.value, counting: !!store.xManual,
});
// The card the zoom acts on: the face-down card itself when the zoom shows its front (cardAction.js actingCard).
const zoomRaw = computed(() => zoomId.value != null ? cardsById.value.get(zoomId.value) ?? (casting.value?.id === zoomId.value ? casting.value : null) : zoomStatic.value);
const zoomAction = computed(() => watchingSeat.value || !zoomRaw.value ? null : actionLabel(actingCard(zoomRaw.value), sel()));
const reminders = computed(() => remindersFor(zoomed.value));
function act(c) {
  pauseAutopass();
  if (!blockOn(c.id)) clickCard(c.id);
  closeZoom();
  // Played from a pile's sheet (exile, graveyard, command): back to the table to see it happen.
  if (sheet.value?.type === 'zone') sheet.value = null;
}
// A card can be lifted when dropping it could do something: what the zoom's button would do, or the
// spell being cast, dragged to its targets.
const canLift = id => !watchingSeat.value && (casting.value?.id === id || liftable(actingCard(cardsById.value.get(id) ?? { id }), sel()));
function drop(id, onto) {
  const r = dropAction({ source: id, onto, ...sel() });
  pauseAutopass();
  for (const c of r.block ?? []) blockOn(c);
  for (const ref of r.clicks ?? []) click(ref);
}
// Paying a cost or counting X, a tap on your own mana source uses it, as a click does on the desktop.
function tap(id) {
  const c = cardsById.value.get(id);
  if (!watchingSeat.value && tapPays(c, sel(), me.value?.id)) { pauseAutopass(); clickCard(id); return; }
  zoom(id);
}
const { lift, down } = useLift({ tap, drop, canLift });
const liftCard = computed(() => lift.id != null ? cardsById.value.get(lift.id) ?? (casting.value?.id === lift.id ? casting.value : null) : null);
const overKey = computed(() => {
  const o = lift.over;
  return o && (o.kind === 'card' ? 'card:' + o.id : o.kind === 'player' ? 'player:' + o.id : o.kind === 'stack' ? 'stack:' + o.id : o.kind);
});

// ---------- Sheets ----------
const sheet = ref(null);   // { type: 'zone', player, zone } | { type: 'stack' } | { type: 'menu' } | { type: 'log' } | { type: 'concede' }
// The table's chat: a sheet of its own, a count of new lines on its button, and new lines shown briefly while it's closed.
const chatUnread = computed(() => sheet.value?.type === 'chat' ? 0 : unread(store.chat, store.chatSeenId, store.seat));
// The format's rules cards (the Horde's) open as their own pile, 'Rules', and leave the Command pile.
const zoneCards = computed(() => {
  if (sheet.value?.type !== 'zone') return [];
  const p = players.value.find(x => x.id === sheet.value.player);
  if (sheet.value.zone === 'Rules') return rulesCards(p);
  const cards = p?.zones[sheet.value.zone] ?? [];
  return sheet.value.zone === 'Command' ? cards.filter(c => c.piece !== 'rules') : cards;
});
const zoneTitle = computed(() => {
  if (sheet.value?.type !== 'zone') return '';
  const p = players.value.find(x => x.id === sheet.value.player);
  const whose = p?.id === me.value?.id ? 'Your' : p?.name + "'s";
  return sheet.value.zone === 'Rules' ? `${whose} format rules` : `${whose} ${sheet.value.zone.toLowerCase()}`;
});
function openZone(p, z) {
  // A library you may see the top of opens that card; one you can't see has nothing to open.
  if (z === 'Library') { const top = p.zones.Library?.[0]; if (top) zoom(top.id); return; }
  sheet.value = { type: 'zone', player: p.id, zone: z };
}
// Under a card in a pile's sheet: what a command zone piece is, or a commander's tax.
const zoneNote = c => c.piece && c.piece !== 'commander' && c.piece !== 'rules' ? pieceLabel(c) : commanderTax(c) ? `Commander tax {${commanderTax(c)}}` : '';
function stackTap(s) {
  if (targetSet.value.has('stack:' + s.id)) { pauseAutopass(); clickStackItem(s.id); return; }
  if (s.source) zoomCard(s.source);
}
// The stack sheet closes when the stack empties.
watch(() => stack.value.length, n => { if (!n && sheet.value?.type === 'stack') sheet.value = null; });

// ---------- Opening hand ----------
// Forge's whole message, each paragraph on its own line: the first says who goes first.
const openingSub = computed(() => (prompt.value?.message || '').split(/\n\s*\n/).map(t => t.trim()).filter(Boolean));
const keepText = computed(() => keepLabel(prompt.value, hand.value.length));
const keepLine = computed(() => keepNote(prompt.value));
function mullCard(c) { pauseAutopass(); clickCard(c.id); }

// ---------- Turn banner, sound ----------
const banner = ref(null);
watch(() => game.value?.turn, (t, old) => {
  if (!t || t === old) return;
  const mine = game.value.activePlayer === me.value?.id || teammates.value.some(p => p.id === game.value.activePlayer);
  const who = players.value.find(p => p.id === game.value.activePlayer)?.name ?? '';
  banner.value = { title: game.value.activePlayer === me.value?.id ? 'Your turn' : mine ? "Your team's turn" : `${who}'s turn`, sub: `Turn ${t}`, key: t, mine };
  setTimeout(() => { if (banner.value?.key === t) banner.value = null; }, 1800);
});
let lastState = null;
watch(() => store.state, s => {
  const events = s && lastState ? diff(lastState, s) : [];
  lastState = s;
  for (const e of events) {
    if (e.type === 'cast') sfx.cast(); else if (e.type === 'land') sfx.land(); else if (e.type === 'attack') sfx.attack();
    else if (e.type === 'myTurn') { sfx.myTurn(); navigator.vibrate?.(30); } else if (e.type === 'turn') sfx.turn();
  }
});

// ---------- End of the game ----------
const endKind = computed(() => {
  const g = store.gameOver;
  if (!g) return 'draw';
  if (g.won != null) return g.draw ? 'draw' : g.won ? 'win' : 'lose';
  if (!g.winner) return 'draw';
  return g.winner === me.value?.name ? 'win' : 'lose';
});
watch(() => store.gameOver, g => { if (g) (endKind.value === 'win' ? sfx.win : sfx.lose)(); });
const hideEnd = ref(false);
watch(() => store.game, () => { hideEnd.value = false; });

function concede() { concedeGame(); sheet.value = null; }
function undo() { pauseAutopass(); undoAction(); }

// ---------- Phase stops and passing until a step (Portrait.vue's diamonds on the desktop) ----------
const stopsOf = key => store.settings.stops[key] ?? [];
function toggleStop(key, id) {
  const set = new Set(stopsOf(key));
  set.has(id) ? set.delete(id) : set.add(id);
  store.settings.stops = { ...store.settings.stops, [key]: [...set] };
  savePersonal();
}
function resetStops() { store.settings.stops = DEFAULT_STOPS; savePersonal(); }
const yieldPlayer = ref(null);
const yieldWho = computed(() => players.value.find(p => p.id === yieldPlayer.value) ?? me.value);
const yieldSteps = PHASES.filter(([id]) => canYieldTo(id));
function passUntil(id) { if (yieldWho.value && yieldUntil(yieldWho.value.id, id)) sheet.value = null; }
const yieldHere = id => yieldsTo(store.state?.yield, yieldWho.value?.id, id);
function openStops() { yieldPlayer.value = game.value?.activePlayer ?? me.value?.id; sheet.value = { type: 'stops' }; }
function toggleFull() { store.settings.fullControl = !store.settings.fullControl; saveSettings(); }
const phaseName = computed(() => PHASE_NAME[game.value?.phase] ?? '');
// Ending the game is its leader's, or the player's own when no lobby has it, as a campaign's.
const runs = computed(() => !store.lobby || leads());
const leavable = computed(() => canLeave(store.welcome));
function leave() { sheet.value = null; store.screen = 'menu'; }
function endForAll() { sheet.value = null; endGame(); }
// One of Forge's puzzles: its goal, folded under the instruction, open when the game starts.
const puzzle = computed(() => game.value?.puzzle ?? null);
const goalOpen = ref(true);
watch(() => puzzle.value?.id, id => { if (id) goalOpen.value = true; });
</script>

<template>
  <div class="mm" :class="{ lifting: lift.id != null, ['x-' + expanded]: expanded }" :style="sizeStyle" @pointerdown="down">
    <div class="bg" :class="{ art: backdrop() }" :style="backdrop() ? { '--art': `url(${JSON.stringify(backdrop())})` } : null"></div>

    <!-- Every other player, as a chip: tap to show their board, drop a card on one to target or attack them. -->
    <!-- The menu button stays put; the chips scroll beside it. -->
    <div class="mm-chiprow">
      <div class="mm-chips">
        <button v-for="p in order" :key="p.id" class="mm-chip" :data-avatar="p.id"
          :class="{ shown: chip(p).shown, valid: chip(p).target, turn: chip(p).turn, lost: chip(p).lost, mate: isMate(p), deciding: deciding(p), over: overKey === 'player:' + p.id }" @click="chipTap(p)">
          <span class="who"><b>{{ p.name }}</b><small v-if="tagsOf(p)">{{ tagsOf(p) }}</small></span>
          <span class="life" :class="badge(p).kind" :title="badge(p).title">{{ badge(p).kind === 'life' ? '♥' : badge(p).kind === 'horde' ? '📚' : '◈' }} {{ badge(p).n }}
            <i v-for="d in deltasOf(p.id)" :key="d.key" class="mm-delta" :class="d.n < 0 ? 'loss' : 'gain'">{{ d.n > 0 ? '+' : '' }}{{ d.n }}</i></span>
          <span v-for="c in playerCounters(p)" :key="c.name" :class="{ poison: c.poison }" :title="c.name">{{ c.poison ? '☠' : c.name.slice(0, 3) }} {{ c.n }}</span>
          <span v-for="d in cmdDmg(p)" :key="d.card.id" class="cmd" :class="{ high: d.n >= 15 }" :title="`Commander damage from ${d.card.name}: 21 loses`">♛ {{ d.n }}</span>
          <span class="hand">✋ {{ p.counts.Hand }}</span>
        </button>
      </div>
      <button class="mm-icon mm-chat" title="Chat" :aria-label="chatUnread ? `Chat, ${chatUnread} new` : 'Chat'" @click="sheet = { type: 'chat' }">💬<span v-if="chatUnread" class="chatcount">{{ chatUnread }}</span></button>
      <button class="mm-icon" title="Menu" aria-label="Menu" @click="sheet = { type: 'menu' }">☰</button>
    </div>
    <ChatBubbles class="mm-bubbles" :hidden="sheet?.type === 'chat'" @open="sheet = { type: 'chat' }" />

    <div class="mm-top" :class="{ folded: expanded === 'mine' }">
      <MobileBoard v-if="shown" :key="shown.id" :player="shown" top @zone="z => openZone(shown, z)" />
      <button class="mm-expand" :title="expanded === 'top' ? 'Back to both boards' : 'Make this board bigger'" @click="expanded = expanded === 'top' ? null : 'top'">{{ expanded === 'top' ? '⤡' : '⤢' }}</button>
    </div>

    <ModeNotes class="mm-notes" />
    <!-- The middle: Forge's instruction, the combat lane and the stack. -->
    <div class="mm-mid">
      <div v-if="puzzle" class="mm-goal" @click="goalOpen = !goalOpen"><b>Goal</b> {{ goalLine(puzzle) }}
        <template v-if="goalOpen"><div class="pgname">{{ puzzle.name }}<template v-if="puzzle.difficulty"> · {{ puzzle.difficulty }}</template></div>
          <p v-for="(t, i) in paragraphs(puzzle.description)" :key="i">{{ t }}</p></template></div>
      <div v-if="bannerText" class="mm-prompt"><b>{{ bannerText.main }}</b><small v-if="bannerText.sub" :class="{ open: promptOpen }" @click="promptOpen = !promptOpen">{{ bannerText.sub }}</small>
        <div v-if="prompt?.cards?.length" class="mm-promptcards"><CardTile v-for="c in prompt.cards" :key="c.id" :card="c" variant="tile" @click="zoomCard(c)" data-nolift /></div></div>
      <div v-if="lane.length" class="mm-lane">
        <div v-for="l in laneShown" :key="l.attacker.id" class="mm-pair" :class="{ ours: l.ours }">
          <div class="host mb-host">
            <CardTile v-for="a in laneAttached.get(l.attacker.id) || []" :key="a.id" :card="a" variant="land" class="attached" />
            <CardTile :card="l.attacker" :count="l.count" variant="tile" class="attacker" :class="{ over: overKey === 'card:' + l.attacker.id }" />
          </div>
          <small class="mm-at">→ {{ defenderName(l.defender) }}</small>
          <div v-if="l.blockers.length" class="mm-blockers"><div v-for="b in l.blockers" :key="b.id" class="host mb-host"><CardTile :card="b" variant="tile" class="blocker" /></div></div>
        </div>
      </div>
      <div v-if="stack.length || casting" class="mm-stack">
        <div v-if="casting" class="mm-sitem casting" :data-card="casting.id"><span class="lbl">Casting</span><b>{{ cardName(casting) }}</b><small v-if="aiming(prompt)">hold and drag it to a target</small></div>
        <button v-if="stack.length" class="mm-sitem" :class="{ valid: targetSet.has('stack:' + stack[0].id) }" :data-stack="stack[0].id" @click="sheet = { type: 'stack' }">
          <span class="lbl">Stack · {{ stack.length }}</span><b>{{ cardName(stack[0].source) || stack[0].text }}</b><small>{{ controllerName(stack[0].controller) }}<template v-if="targetsOf(stack[0]).length"> → <em class="mm-tgt">{{ targetsOf(stack[0]).join(', ') }}</em></template></small>
        </button>
      </div>
    </div>

    <div class="mm-mine" :class="{ folded: expanded === 'top' }">
      <MobileBoard v-if="me" :player="me" @zone="z => openZone(me, z)" />
      <button class="mm-expand" :title="expanded === 'mine' ? 'Back to both boards' : 'Make this board bigger'" @click="expanded = expanded === 'mine' ? null : 'mine'">{{ expanded === 'mine' ? '⤡' : '⤢' }}</button>
    </div>

    <!-- Your hand: scroll it sideways; hold a card and drag it up to play it. -->
    <div class="mm-hand" data-drop="hand">
      <CardTile v-for="c in hand" :key="c.id" :card="c" :class="{ lifted: lift.id === c.id }" />
      <div v-if="!hand.length" class="mm-handempty">No cards in hand</div>
    </div>

    <div class="mm-bar">
      <div class="mm-left">
        <div v-if="me" class="mm-me" :data-avatar="me.id" :class="{ valid: targetSet.has('player:' + me.id), over: overKey === 'player:' + me.id }" @click="meTap">
          <b>♥ {{ me.life }}<i v-for="d in deltasOf(me.id)" :key="d.key" class="mm-delta" :class="d.n < 0 ? 'loss' : 'gain'">{{ d.n > 0 ? '+' : '' }}{{ d.n }}</i></b>
          <span v-for="c in playerCounters(me)" :key="c.name" :class="{ poison: c.poison }" :title="c.name">{{ c.poison ? '☠' : c.name.slice(0, 3) }} {{ c.n }}</span>
          <span v-for="d in cmdDmg(me)" :key="d.card.id" class="cmd" :class="{ high: d.n >= 15 }">♛ {{ d.n }} {{ d.card.name }}</span>
        </div>
        <!-- BANG! Magic: your own role; a tap shows its objective. -->
        <BangRole v-if="bang?.you && !watchingSeat" compact />
        <button v-if="!watchingSeat" class="mm-stops" aria-label="Phase stops" @click="openStops">◆ {{ phaseName || 'Stops' }}</button>
        <button v-if="selection.undo && !watchingSeat" class="mm-undo" @click="undo">↶ Undo</button>
      </div>
      <PassButton v-if="!watchingSeat" />
    </div>

    <div v-if="watchingSeat || waiting.length" class="mm-seatnote">
      <span v-if="watchingSeat">Watching {{ seatName }}. This page can't act for it.</span>
      <span v-for="s in waiting" :key="s.seat">Waiting for {{ s.name }} to come back.</span>
    </div>
    <DiceRoll />
    <div v-if="banner" :key="banner.key" class="mm-banner" :class="banner.mine ? 'mine' : 'theirs'"><b>{{ banner.title }}</b><span>{{ banner.sub }}</span></div>
    <div class="toasts"><div v-for="t in store.toasts" :key="t.id" class="toast" :class="t.kind">{{ t.title ? t.title + ': ' : '' }}{{ t.message }}</div></div>
    <div v-if="!store.connected" class="status bad">Reconnecting…</div>

    <!-- The lifted card, under the finger. -->
    <div v-if="liftCard" class="mm-ghost" :style="{ left: lift.x + 'px', top: lift.y + 'px' }">
      <img v-if="fullImage(liftCard)" :src="fullImage(liftCard)" alt=""><div v-else class="nameplate"><b>{{ liftCard.name }}</b></div>
    </div>

    <!-- The zoomed card, with what it can do now. -->
    <div v-if="zoomed" class="mm-sheet zoom" @click.self="dismissZoom">
      <div class="mm-zoom" @click.self="dismissZoom">
        <div v-if="zoomed.lookingUnder" class="facedown-tag">Face down</div>
        <!-- The planar die has no picture: its plate says what a roll costs. -->
        <div v-if="zoomed.piece === 'planarDie'" class="nameplate big die"><b>🎲 Planar die</b><p>Roll it in your main phase with the stack empty. The first roll each turn is free; each roll after costs {1} more.</p></div>
        <DrawnCard v-else-if="zoomed.artOnly" :card="zoomed" />
        <img v-else-if="fullImage(zoomed)" :src="fullImage(zoomed)" alt="" :class="{ sideways: zoomed.piece === 'plane' || zoomed.piece === 'phenomenon' }" @click="dismissZoom">
        <div v-else class="nameplate big"><b>{{ zoomed.name }}</b><p>{{ zoomed.type }}</p><p>{{ zoomed.text }}</p></div>
        <div v-if="reminders.length" class="mm-reminders"><div v-for="r in reminders" :key="r.name"><b>{{ r.name }}</b> {{ r.text }}</div></div>
        <div class="mm-zoombtns">
          <button @click="closeZoom">Close</button>
          <button v-if="zoomAction" class="primary" @click="act(zoomRaw)">{{ zoomAction }}</button>
        </div>
      </div>
    </div>

    <div v-if="sheet" class="mm-sheet" @click.self="sheet = null">
      <ChatPanel v-if="sheet.type === 'chat'" class="mm-chatpanel" @close="sheet = null" />
      <div v-else class="mm-panel">
        <template v-if="sheet.type === 'zone'">
          <h3>{{ zoneTitle }} <small>{{ zoneCards.length }}</small></h3>
          <div class="mm-grid"><div v-for="c in zoneCards" :key="c.id" class="mm-gcard" :class="{ playable: actionableSet.has(c.id) }"><CardTile :card="c" /><small v-if="zoneNote(c)">{{ zoneNote(c) }}</small><small v-else-if="c.exiledFor">{{ waitingLabel(c) }}</small></div><div v-if="!zoneCards.length" class="mm-empty">Empty.</div></div>
        </template>
        <template v-else-if="sheet.type === 'stops'">
          <h3>Phase stops <small>the game stops for you at the lit steps</small></h3>
          <div class="mm-stopset"><b>Your turns</b>
            <div class="mm-steps"><button v-for="[id, name] in PHASES" :key="id" :class="{ on: stopsOf('mine').includes(id) }" :aria-pressed="stopsOf('mine').includes(id)" @click="toggleStop('mine', id)">{{ name }}</button></div></div>
          <div class="mm-stopset"><b>Other players' turns</b>
            <div class="mm-steps"><button v-for="[id, name] in PHASES" :key="id" :class="{ on: stopsOf('theirs').includes(id) }" :aria-pressed="stopsOf('theirs').includes(id)" @click="toggleStop('theirs', id)">{{ name }}</button></div></div>
          <div class="mm-menubtns"><button @click="resetStops">Reset stops</button></div>
          <div class="mm-stopset"><b>Pass until a step</b><small>Passes everything until then. Forge still asks you anything that needs a decision.</small>
            <div class="mm-steps who"><button v-for="p in players.filter(x => !x.lost)" :key="p.id" :class="{ on: yieldWho?.id === p.id }" @click="yieldPlayer = p.id">{{ p.id === me?.id ? 'Your turn' : p.name + "'s turn" }}</button></div>
            <div class="mm-steps"><button v-for="[id, name] in yieldSteps" :key="id" :class="{ on: yieldHere(id) }" :disabled="!game?.turn" @click="passUntil(id)">{{ name }}</button></div></div>
        </template>
        <template v-else-if="sheet.type === 'stack'">
          <h3>Stack <small>top first · tap to read</small></h3>
          <div v-for="s in stack" :key="s.id" class="mm-srow" :class="{ valid: targetSet.has('stack:' + s.id) }" :data-stack="s.id" data-nolift @click="stackTap(s)">
            <img v-if="s.kind === 'spell' && s.source && fullImage(s.source)" :src="fullImage(s.source)" alt="">
            <AbilityCard v-else :source="s.source" :text="s.text" />
            <div><b>{{ cardName(s.source) }}</b><small>{{ controllerName(s.controller) }}</small><p>{{ s.text }}</p>
              <p v-if="targetsOf(s).length" class="mm-tgt">Targets {{ targetsOf(s).join(', ') }}</p>
              <button v-if="!watchingSeat && autoYieldControl(s)" class="alwayspass" :class="{ on: s.autoYield }" @click.stop="alwaysPass(s.yieldKey, !s.autoYield)">{{ s.autoYield ? '✓ Always pass' : 'Always pass' }}</button></div>
          </div>
        </template>
        <template v-else-if="sheet.type === 'log'">
          <h3>Game log</h3>
          <div class="mm-log"><div v-for="(l, i) in [...(game?.log ?? [])].reverse()" :key="i">{{ l }}</div></div>
        </template>
        <template v-else-if="sheet.type === 'menu'">
          <h3>Menu</h3>
          <label class="mm-row">Card size <span><button @click="resize(-1)">−</button> <button @click="resize(1)">+</button></span></label>
          <label class="mm-row">Full control: stop at every priority <input type="checkbox" :checked="store.settings.fullControl" @change="toggleFull"></label>
          <label class="mm-row">Sound <input v-model="store.settings.sound" type="checkbox" @change="saveSettings()"></label>
          <label class="mm-row">When you could respond, pass after
            <select v-model.number="store.settings.responseSeconds" @change="saveSettings()"><option :value="3">3 s</option><option :value="5">5 s</option><option :value="8">8 s</option><option :value="15">15 s</option><option :value="0">Never</option></select></label>
          <label class="mm-row">With something on the stack, wait at least
            <select v-model.number="store.settings.stackSeconds" @change="saveSettings()"><option :value="0">No wait</option><option :value="1">1 s</option><option :value="2">2 s</option><option :value="3">3 s</option><option :value="5">5 s</option></select></label>
          <label class="mm-row">Rope on your decisions after
            <select v-model.number="store.settings.ropeSeconds" @change="saveSettings()"><option :value="15">15 s</option><option :value="30">30 s</option><option :value="60">60 s</option><option :value="120">2 min</option><option :value="0">Off</option></select></label>
          <label class="mm-row">Music volume <input v-model.number="store.settings.musicVolume" type="range" min="0" max="1" step="0.05" @change="saveSettings()"></label>
          <!-- The abilities Forge always passes on for this seat (yields.js), each with a way back. -->
          <div v-if="store.state?.autoYields?.length && !watchingSeat" class="mm-autoyields"><b>Always passing on</b>
            <div v-for="k in store.state.autoYields" :key="k" class="mm-row"><small>{{ k }}</small><button @click="alwaysPass(k, false)">Stop</button></div></div>
          <div class="mm-menubtns">
            <button v-if="!watchingSeat" @click="openStops">Phase stops</button>
            <button @click="sheet = { type: 'log' }">Game log</button>
            <button @click="switchUi('main')">Desktop view</button>
            <button v-if="!watchingSeat" @click="sheet = { type: 'concede' }">Concede</button>
            <button v-if="store.lobby && leads()" @click="sheet = { type: 'players' }">Players</button>
            <button v-if="runs && leavable" @click="sheet = { type: 'endGame' }">End game</button>
            <button v-if="leavable" @click="leave">Leave game</button>
          </div>
          <SceneChoice v-if="leavable" class="mm-row" />
        </template>
        <template v-else-if="sheet.type === 'endGame'">
          <h3>End this game for everyone?</h3>
          <small>The game stops for every player, and is saved as ended.</small>
          <div class="mm-menubtns"><button @click="sheet = null">Keep playing</button><button class="primary" @click="endForAll">End game</button></div>
        </template>
        <template v-else-if="sheet.type === 'players'">
          <GamePlayers class="mm-players" @close="sheet = null" />
        </template>
        <template v-else-if="sheet.type === 'concede'">
          <h3>Concede this game?</h3>
          <div class="mm-menubtns"><button @click="sheet = null">Keep playing</button><button class="primary" @click="concede">Concede</button></div>
        </template>
        <!-- The players panel has its own. -->
        <button v-if="sheet.type !== 'players'" class="mm-close" @click="sheet = null">Close</button>
      </div>
    </div>

    <div v-if="mulligan && !store.asks.length && !peek && !watchingSeat" class="mm-mulligan">
      <div class="mtitle">Opening hand</div>
      <div v-for="(line, i) in openingSub" :key="i" class="msub" :class="{ first: i === 0 && openingSub.length > 1 }">{{ line }}</div>
      <div class="mm-mullhand" data-nolift><CardTile v-for="c in hand" :key="c.id" :card="c" @click="mullCard(c)" /></div>
      <div v-if="keepLine" class="mnote">{{ keepLine }}</div>
      <div class="mm-menubtns">
        <button v-if="prompt.cancelEnabled" @click="press('cancel')">{{ prompt.cancel }}</button>
        <button class="primary" :disabled="!prompt.okEnabled" @click="passNow()">{{ keepText }}</button>
      </div>
      <button class="mm-link" @click="peek = true">View battlefield</button>
    </div>
    <button v-if="mulligan && peek" class="mm-peekback primary" @click="peek = false">Back to your hand</button>

    <div v-if="store.gameOver && !hideEnd && !store.asks.length" class="mm-end" :class="endKind">
      <GameEnd :end-kind="endKind" @done="sheet = null; hideEnd = false" />
      <button class="mm-link" @click="hideEnd = true">View battlefield</button>
    </div>
  </div>
</template>
