<script setup>
import { attackWithEverything } from './seatActions.js';
import { computed, onUnmounted, ref, watch } from 'vue';
import { store } from '../store.js';
import { press, isWatching, payX, stopX } from './match.js';
import { saveSettings } from '../app/actions.js';
import { manualButton } from './xpay.js';
import { game, me, PHASES, PHASE_NAME } from './game.js';
import { turnStep, passButtons } from './controls.js';
import { autopass, passNow, pauseAutopass, passTurn, resolveAll, stopYield, lastPress } from './priority.js';
import { yieldText } from './yields.js';
import { timeLeft, waitingLine } from './waiting.js';
import { rope, ropeLeft } from './rope.js';
import { ourTurn, teammatesDeciding, nameList, awaitingAnswer, whoseTurn } from './teamTurn.js';

// Arena-style buttons at the bottom right. The main button says where passing goes; other
// choices Forge offers (cancel, no attacks, attack with everything) sit above it.
const p = computed(() => store.prompt);
const counting = computed(() => autopass.deadline && !autopass.paused);
const left = computed(() => counting.value ? Math.max(0, (autopass.deadline - autopass.now) / 1000) : 0);
const fraction = computed(() => counting.value ? Math.min(1, left.value * 1000 / autopass.total) : 0);
const myTurn = computed(() => ourTurn(game.value, me.value?.id));
// With shared team turns Forge asks teammates one after another (attackers, blockers, mulligans,
// priority with an LLM teammate): once you have answered, the button names who the game waits on.
const teamDeciding = computed(() => teammatesDeciding(game.value, me.value?.id, p.value));
// The turn and step in words, at the left of the small row under the button.
const where = computed(() => turnStep(game.value, me.value?.id, id => PHASE_NAME[id], store.settings.turnMarkers ? whoseTurn(game.value, me.value?.id) : null));
// Arena's rope (rope.js): shown once the quiet allowance is over, burning down to the default choice.
const burning = computed(() => rope.active && autopass.now >= rope.fuseAt);
const ropeSecs = computed(() => Math.max(0, Math.ceil((rope.end - autopass.now) / 1000)));

// Arena warns before cleanup when you'll have to discard.
// maxHand is absent when the hand size is unlimited.
const maxHand = computed(() => me.value?.maxHand ?? null);
const discardWarn = computed(() => myTurn.value && maxHand.value != null && (me.value?.counts.Hand ?? 0) > maxHand.value && game.value?.phase !== 'CLEANUP');

// Forge's yield for the seat (yields.js): Forge passes by itself until it ends or is stopped.
const yielding = computed(() => isWatching() ? '' : yieldText(store.state?.yield, game.value?.players, me.value?.id, id => PHASE_NAME[id]));

// The buttons' labels (controls.js passButtons), which the AI annotations read too.
const buttons = computed(() => passButtons({
  prompt: p.value, game: game.value, myTurn: myTurn.value, stops: store.settings.stops, order: PHASES.map(([id]) => id),
  teamDeciding: teamDeciding.value.length ? nameList(teamDeciding.value.map(t => t.name)) : null,
  yielding: yielding.value,
}));
const choice = computed(() => buttons.value.main);
const second = computed(() => buttons.value.second);
// In a lobby with time limits, how long this player still has.
const ownTime = computed(() => timeLeft(me.value?.waiting?.left, now.value - stateAt.value));
// Who the game waits on and what they're doing (waiting.js). The server says it for people's and
// LLMs' seats; for Forge's AI, whoever has priority. The time counts on between states.
const stateAt = ref(Date.now()), now = ref(Date.now());
watch(game, () => { stateAt.value = now.value = Date.now(); });
const tick = setInterval(() => { now.value = Date.now(); }, 1000);
onUnmounted(() => clearInterval(tick));
// A press of the main button waiting for the server's answer (teamTurn.js awaitingAnswer): the
// button keeps its label, disabled, so the press shows it went in. now ticks, so a press Forge
// ignored frees the button.
const sent = computed(() => awaitingAnswer(p.value, lastPress, now.value));
const main = computed(() => sent.value && !teamDeciding.value.length ? { label: choice.value.label, sub: 'Waiting…' } : choice.value);
const waiting = computed(() => {
  if ((p.value?.okEnabled && !teamDeciding.value.length) || store.asks.length || me.value?.waiting) return '';
  const g = game.value; if (!g) return '';
  const line = waitingLine(g, me.value?.id, now.value - stateAt.value);
  if (line) return line;
  const who = g.players.find(x => x.priority && x.id !== me.value?.id) ?? g.players.find(x => x.id === g.activePlayer);
  return who && who.id !== me.value?.id ? `Waiting for ${who.name}…` : '';
});
// While the seat counts a spell's X out by tapping (xpay.js): "Pay N" casts it again, and "Stop counting" leaves the mana floating.
const manual = computed(() => isWatching() ? null : store.xManual);
const pay = computed(() => manualButton(manual.value));
function payManual() { pauseAutopass(); payX(); }
function stopManual() { stopX(); }
function toggleFull() { store.settings.fullControl = !store.settings.fullControl; saveSettings(); }
function cancel() { pauseAutopass(); press('cancel'); }
</script>

<template>
  <div class="passbox">
    <div class="passinfo">
      <span v-if="yielding">Passing {{ yielding }}</span>
      <span v-else-if="burning">Out of time in {{ ropeSecs }}s · any action adds a little</span>
      <span v-else-if="counting">{{ autopass.reason }} · passing in {{ Math.ceil(left) }}s · any key to stop</span>
      <span v-else-if="autopass.paused">Paused · take your time</span>
      <span v-else-if="waiting">{{ waiting }}</span>
      <span v-else-if="ownTime" role="timer">{{ ownTime }} to decide</span>
      <span v-else-if="p?.okEnabled && autopass.reason">{{ autopass.reason }}</span>
    </div>
    <div v-if="discardWarn" class="discardnote">You will need to discard down to {{ maxHand }} at the end of your turn.</div>
    <button v-if="buttons.allAttack" class="ctxbtn hot" title="Ctrl+A" @click="attackWithEverything()">All Attack</button>
    <button v-if="second" class="ctxbtn second" @click="cancel">{{ second }}</button>
    <button v-if="yielding" class="ctxbtn hot" title="Stop passing: Forge asks again at the next priority" @click="stopYield">Stop passing</button>
    <!-- Arena's Resolve All, as Forge's yield until the stack is empty (priority.js). -->
    <button v-if="buttons.resolveAll && !yielding" class="ctxbtn" title="Pass until the stack is empty, whatever is added to it. You are still asked anything that needs a decision." @click="resolveAll">Resolve All</button>
    <div v-if="burning" class="rope" role="timer" :aria-label="`${ropeSecs} seconds left`"><i :style="{ width: ropeLeft(rope, autopass.now) * 100 + '%' }"></i></div>
    <div v-if="manual" class="discardnote">Counting X for {{ manual.card.name }}: tap your lands for mana, then pick the floating mana to pay with.</div>
    <button v-if="manual" class="ctxbtn" title="Stop counting; the mana stays floating" @click="stopManual">Stop counting</button>
    <div v-if="pay" class="passrow">
      <button class="passbtn" :disabled="!pay.enabled" :title="pay.title" @click="payManual"><span class="lbl">{{ pay.label }}</span></button>
    </div>
    <div v-else class="passrow">
      <button class="passbtn" :disabled="!p?.okEnabled || teamDeciding.length > 0 || sent" @click="passNow" @contextmenu.prevent="pauseAutopass">
        <svg v-if="counting" viewBox="0 0 36 36" class="ring"><circle cx="18" cy="18" r="16" :style="{ strokeDashoffset: 100.5 * (1 - fraction) }" /></svg>
        <span class="lbl">{{ main.label }}</span>
        <small v-if="main.sub">{{ main.sub }}</small>
      </button>
    </div>
    <div class="passrow minor">
      <span v-if="where" class="turnstep" :class="{ mine: where.mine }" :title="where.tip">{{ where.text }}</span>
      <span v-if="rope.hourglasses" class="hourglasses" :title="`${rope.hourglasses} time extension${rope.hourglasses > 1 ? 's' : ''}: each gives 30 seconds more when the rope runs out. Three of your turns without the rope earn one.`">⌛{{ rope.hourglasses }}</span>
      <button class="fullctl" :class="{ on: store.settings.fullControl }" title="Full control (F): stop at every priority, never pass automatically" @click="toggleFull">Full control</button>
      <button class="skipturn" title="Pass until end of turn (Ctrl+E). Right-click a step's diamond by a portrait to pass until that step." @click="passTurn()">»</button>
    </div>
  </div>
</template>
