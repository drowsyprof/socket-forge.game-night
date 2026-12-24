<script setup>
// The match, for a screen across the room. One other player's board at the top and yours under it, with
// the players as chips to switch boards, and your hand along the bottom. The panel at the right always has
// what you would otherwise have to open: the turn, what Forge asks, the card in focus, and the stack.
//
// Everything is chosen with a click, which focus.js makes for the controller. A mouse works too.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { store } from '../../shared/src/store.js';
import { alwaysPass, clickCard, clickPlayer, clickStackItem, concede, undo } from '../../shared/src/game/seatActions.js';
import { endGame, playSeat } from '../../shared/src/game/match.js';
import { saveSettings } from '../../shared/src/app/actions.js';
import { switchUi } from '../../shared/src/app/uiMode.js';
import { canLeave } from '../../shared/src/adventure/adventure.js';
import { fullImage } from '../../shared/src/cards/images.js';
import { actionableSet, blockOn, blockPick, cardsById, chosenSet, combatRole, commanderTax, game, input, me, players, selection, targetSet, teammates } from '../../shared/src/game/game.js';
import { actingCard, actionLabel } from '../../shared/src/game/cardAction.js';
import { attachmentsByHost } from '../../shared/src/game/grouping.js';
import { autopass, pauseAutopass } from '../../shared/src/game/priority.js';
import { autoYieldControl } from '../../shared/src/game/yields.js';
import { backdrop } from '../../shared/src/game/scene.js';
import { boardOrder, followBoard, laneGroups, stackTargets } from '../../shared/src/game/oneBoard.js';
import { caption, castingCard, lookUnder, reminders } from '../../shared/src/game/matchView.js';
import { goalLine } from '../../shared/src/puzzles/puzzles.js';
import { leads } from '../../shared/src/lobby/lobbies.js';
import { mySeat, waitingFor, watching } from '../../shared/src/game/seats.js';
import { rulesCards } from '../../shared/src/lobby/variants.js';
import { seatOrder } from '../../shared/src/game/layout.js';
import { unread } from '../../shared/src/chat/chat.js';
import AbilityCard from '../../shared/src/cards/AbilityCard.vue';
import Battlefield from '../../shared/src/game/Battlefield.vue';
import CardTile from '../../shared/src/cards/CardTile.vue';
import DrawnCard from '../../shared/src/cards/DrawnCard.vue';
import CardZoom from '../../shared/src/cards/CardZoom.vue';
import ChatPanel from '../../shared/src/chat/ChatPanel.vue';
import DiceRoll from '../../shared/src/game/DiceRoll.vue';
import GameEnd from '../../shared/src/game/GameEnd.vue';
import GamePlayers from '../../shared/src/lobby/GamePlayers.vue';
import ModeNotes from '../../shared/src/modes/ModeNotes.vue';
import PassButton from '../../shared/src/game/PassButton.vue';
import PlayerChip from './PlayerChip.vue';
import { focused, refocus } from './focus.js';
import { onPress } from './controller.js';

/** press: what A would do to what is in focus, in words. */
const emit = defineEmits(['press']);

const onlyWatching = computed(() => watching(store.table, playSeat()));

// ---------- Sizes ----------
// The cards' height comes from the screen's: two boards of two rows each, the combat lane and the hand.
// Battlefield.vue makes them smaller where a row wouldn't fit.
const cardHeight = ref(120);
function fit() { cardHeight.value = Math.round(Math.max(60, Math.min(230, (window.innerHeight - 190) / 5))); }
fit();
onMounted(() => window.addEventListener('resize', fit));
onBeforeUnmount(() => window.removeEventListener('resize', fit));
const sizes = computed(() => ({ '--ch': `${cardHeight.value}px`, '--chs': `${cardHeight.value * 0.6}px`, '--hover': 1 }));

// ---------- Whose board is at the top ----------
const others = computed(() => boardOrder(seatOrder(players.value, me.value?.id), new Set(teammates.value.map(t => t.id))));
const board = ref(null);
watch(game, (now, before) => { board.value = followBoard(board.value, others.value, before, now, me.value?.id); }, { immediate: true });
const shown = computed(() => others.value.find(p => p.id === board.value?.id) ?? null);
function show(player) { board.value = { id: player.id, pinned: true }; }
function showNext(step) {
  const at = others.value.findIndex(p => p.id === shown.value?.id);
  show(others.value[(at + step + others.value.length) % others.value.length]);
}
function choosePlayer(player) {
  if (player.id !== me.value?.id) show(player);
  if (!onlyWatching.value && targetSet.value.has('player:' + player.id)) { pauseAutopass(); clickPlayer(player.id); }
}

// ---------- What is in focus ----------
const focusedCard = computed(() => {
  const id = focused.value?.closest('[data-card]')?.dataset.card;
  return id === undefined ? null : cardsById.value.get(+id) ?? (casting.value?.id === +id ? casting.value : null);
});
// The last card stays in the panel while the focus is on a button.
const reading = ref(null);
watch(focusedCard, c => { if (c && !c.hidden || c?.face) reading.value = lookUnder(c); }, { immediate: true });
watch(() => store.game, () => { reading.value = null; });
/** What a click on a card would do now, in words, or null for nothing. */
const labelFor = card => actionLabel(actingCard(card), {
  input: input.value, targets: targetSet.value, chosen: chosenSet.value, actionable: actionableSet.value, attackers: combatRole.value.attackers,
  picking: blockPick.picking, mana: new Set(selection.value.mana ?? []),
});
/** What A would do to what is in focus, in words. */
const action = computed(() => {
  if (onlyWatching.value) return null;
  const el = focused.value;
  if (el?.matches('[data-avatar]')) return targetSet.value.has('player:' + el.dataset.avatar) ? 'Choose this player' : 'Show this board';
  if (el?.matches('[data-pile]')) return 'Look through it';
  if (el?.matches('[data-stack]')) return targetSet.value.has('stack:' + el.dataset.stack) ? 'Target this' : 'Read';
  if (!focusedCard.value) return null;
  return labelFor(focusedCard.value) ?? 'Nothing to do now';
});
watch(action, words => emit('press', words), { immediate: true });
// Your turn starts on something you can do.
const myMain = computed(() => game.value?.phase === 'MAIN1' && input.value === 'InputPassPriority' && game.value.activePlayer === me.value?.id ? game.value.turn : null);
watch(myMain, turn => { if (turn) refocus(); }, { flush: 'post' });
// Attacking and blocking start on a creature that can. The players to attack are choices too, but not the first.
const fighting = computed(() => (input.value === 'InputAttack' || input.value === 'InputBlock')
  && (me.value?.zones.Battlefield ?? []).some(c => actionableSet.value.has(c.id) || targetSet.value.has('card:' + c.id)));
let fought = null;   // the turn it did so for, as the prompt goes on after each choice
watch(fighting, on => {
  const turn = `${store.game} ${game.value?.turn} ${input.value}`;
  if (!on || turn === fought) return;
  fought = turn;
  refocus('.cm-board.mine .valid, .cm-board.mine .actionable');
}, { flush: 'post' });
// Moving the focus means the player is thinking: the countdown to passing stops, as for a key in the main UI.
onBeforeUnmount(onPress(button => { if (autopass.deadline && button !== 'x' && button !== 'rb') pauseAutopass(); }));

// Only what the bar offers. Forge would start casting a card that can't be paid for.
function choose(card) { if (onlyWatching.value || !labelFor(card)) return; pauseAutopass(); if (!blockOn(card.id)) clickCard(card.id); }

// ---------- The middle and the panel ----------
const prompt = computed(() => store.prompt);
const casting = computed(() => castingCard(prompt.value));
const stack = computed(() => [...(game.value?.stack ?? [])]);
const hand = computed(() => me.value?.zones.Hand ?? []);
const asked = computed(() => {
  const x = prompt.value;
  if (!x?.message || !x.input || x.input === 'InputPassPriority' || store.asks.length) return null;
  const blocker = blockPick.picking != null && x.input === 'InputBlock' ? cardsById.value.get(blockPick.picking) : null;
  return blocker ? { main: 'Choose the attacker it blocks', sub: `Blocking with ${blocker.name}.` } : caption(x.input, x.message, game.value?.selection);
});
const attached = computed(() => attachmentsByHost(players.value));
const ours = computed(() => new Set([me.value?.id, ...teammates.value.map(t => t.id)]));
const lane = computed(() => laneGroups((game.value?.combat?.attackers ?? []).map(a => {
  const attacker = cardsById.value.get(a.card);
  return { attacker, blockers: a.blockers.map(b => cardsById.value.get(b)).filter(Boolean), defender: a.defender, ours: ours.value.has(attacker?.controller) };
}).filter(pair => pair.attacker), attached.value));
function nameOf(ref) {
  const [kind, id] = ref?.split(':') ?? [];
  if (kind === 'player') return +id === me.value?.id ? 'you' : players.value.find(p => p.id === +id)?.name ?? '';
  return cardsById.value.get(+id)?.name ?? '';
}
const targetsOf = item => stackTargets(item, { cards: cardsById.value, players: players.value, stack: stack.value, meId: me.value?.id }).join(', ');
const controllerOf = item => item.controller === me.value?.id ? 'You' : players.value.find(p => p.id === item.controller)?.name;
function chooseStackItem(item) {
  if (targetSet.value.has('stack:' + item.id)) { pauseAutopass(); clickStackItem(item.id); }
  else if (item.source) zoomed.value = lookUnder(item.source);
}
const absent = computed(() => waitingFor(store.table, playSeat()));
const newLines = computed(() => unread(store.chat, store.chatSeenId, store.player));

// ---------- What opens over the table ----------
const open = ref(null);      // { type: 'menu' | 'log' | 'chat' | 'players' | 'concede' | 'endGame' } or { type: 'zone', player, zone }
const zoomed = ref(null);    // a card, large
// What opens takes the focus, even from something it doesn't cover.
watch([open, zoomed], ([o, z]) => { if (o || z) refocus(); }, { flush: 'post' });
const pile = computed(() => {
  if (open.value?.type !== 'zone') return null;
  const player = players.value.find(p => p.id === open.value.player);
  const whose = player?.id === me.value?.id ? 'Your' : `${player?.name}'s`;
  return { title: `${whose} ${open.value.zone.toLowerCase()}`, cards: player?.zones[open.value.zone] ?? [] };
});
function chooseInPile(card) { choose(card); if (actionableSet.value.has(card.id)) open.value = null; }
function read(event) {
  const id = event.target.closest('[data-card]')?.dataset.card;
  const card = id === undefined ? null : cardsById.value.get(+id) ?? pile.value?.cards.find(c => c.id === +id);
  if (!card || card.hidden && !card.face) return;
  event.preventDefault();
  zoomed.value = lookUnder(card);
}
const rules = computed(() => players.value.flatMap(p => rulesCards(p)));
const mayLeave = computed(() => canLeave(store.welcome));
const mayEnd = computed(() => mayLeave.value && (store.lobby ? leads() : !!store.welcome?.admin));

// ---------- The end ----------
const endKind = computed(() => {
  const over = store.gameOver;
  if (!over || over.draw) return 'draw';
  if (over.won != null) return over.won ? 'win' : 'lose';
  return !over.winner ? 'draw' : over.winner === me.value?.name ? 'win' : 'lose';
});
const tableAfter = ref(false);   // looking at the table after the game
watch(() => store.game, () => { tableAfter.value = false; open.value = null; zoomed.value = null; });
</script>

<template>
  <div class="cm" :style="sizes" @contextmenu="read">
    <div class="bg" :class="{ art: backdrop() }" :style="backdrop() ? { '--art': `url(${JSON.stringify(backdrop())})` } : null"></div>

    <main class="cm-table">
      <div class="cm-players" data-pad-row>
        <PlayerChip v-for="p in others" :key="p.id" :player="p" :shown="p.id === shown?.id" @choose="choosePlayer(p)" />
        <template v-if="others.length > 1">
          <button class="cm-turnboard" data-pad="lt" data-pad-skip aria-label="Last board" @click="showNext(-1)">‹</button>
          <button class="cm-turnboard" data-pad="rt" data-pad-skip aria-label="Next board" @click="showNext(1)">›</button>
        </template>
      </div>
      <div class="cm-board"><Battlefield v-if="shown" :key="shown.id" :player="shown" opp @zone="zone => open = { type: 'zone', player: shown.id, zone }" /></div>

      <div class="cm-lane" data-pad-row>
        <div v-for="pair in lane" :key="pair.attacker.id" class="cm-pair" :class="{ ours: pair.ours }">
          <!-- With a blocker picked, every attacker is what the prompt wants. -->
          <CardTile :card="pair.attacker" :count="pair.count" variant="tile" :class="{ valid: blockPick.picking != null }" @click="choose(pair.attacker)" />
          <CardTile v-for="b in pair.blockers" :key="b.id" :card="b" variant="tile" class="blocker" @click="choose(b)" />
          <small>→ {{ nameOf(pair.defender) }}</small>
        </div>
      </div>

      <div class="cm-board mine"><Battlefield v-if="me" :player="me" @zone="zone => open = { type: 'zone', player: me.id, zone }" /></div>
      <div class="cm-bottom">
        <PlayerChip v-if="me" :player="me" class="me" @choose="choosePlayer(me)" />
        <div class="cm-hand" data-pad-row :style="{ '--cards': hand.length }">
          <CardTile v-for="c in hand" :key="c.id" :card="c" :class="{ up: focusedCard?.id === c.id }" @click="choose(c)" />
        </div>
      </div>
    </main>

    <aside class="cm-panel">
      <div class="cm-corner">
        <button data-pad="lb" :disabled="!selection.undo || onlyWatching" @click="pauseAutopass(); undo()">Undo</button>
        <button data-pad="view" @click="open = { type: 'chat' }">Chat<template v-if="newLines"> ({{ newLines }})</template></button>
        <button data-pad="menu" @click="open = { type: 'menu' }">Menu</button>
      </div>
      <div v-if="onlyWatching" class="cm-note">Watching {{ mySeat(store.table, playSeat())?.name ?? 'the game' }}.</div>
      <div v-for="s in absent" :key="s.seat" class="cm-note">Waiting for {{ s.name }} to come back.</div>
      <div v-if="game?.puzzle" class="cm-note"><b>Goal</b> {{ goalLine(game.puzzle) }}</div>
      <ModeNotes class="cm-notes" />

      <div v-if="asked" class="cm-asked"><b>{{ asked.main }}</b><small v-if="asked.sub">{{ asked.sub }}</small>
        <div v-if="prompt.cards?.length" class="cm-askedcards"><CardTile v-for="c in prompt.cards" :key="c.id" :card="c" variant="tile" plain /></div></div>

      <div v-if="casting || stack.length" class="cm-stack">
        <div v-if="casting" class="cm-item casting"><small>Casting</small><b>{{ lookUnder(casting).name }}</b></div>
        <button v-for="(item, i) in stack" :key="item.id" class="cm-item" :class="{ valid: targetSet.has('stack:' + item.id) }" :data-stack="item.id" @click="chooseStackItem(item)">
          <small>{{ i ? 'Then' : 'Resolves next' }} · {{ controllerOf(item) }}</small>
          <b>{{ item.source ? lookUnder(item.source).name || 'Face-down spell' : item.text }}</b>
          <small v-if="targetsOf(item)">→ {{ targetsOf(item) }}</small>
        </button>
        <button v-if="stack[0] && autoYieldControl(stack[0]) && !onlyWatching" class="cm-always" @click="alwaysPass(stack[0].yieldKey, !stack[0].autoYield)">{{ stack[0].autoYield ? '✓ Always passing on it' : 'Always pass on it' }}</button>
      </div>

      <div class="cm-reading">
        <template v-if="reading">
          <DrawnCard v-if="reading.artOnly" :card="reading" />
          <img v-else-if="fullImage(reading)" :src="fullImage(reading)" :alt="reading.name">
          <AbilityCard v-else :source="reading" :text="reading.text" />
          <p v-if="commanderTax(reading)">Commander tax {{ '{' + commanderTax(reading) + '}' }}</p>
          <p v-for="r in reminders(reading).slice(0, 2)" :key="r.name"><b>{{ r.name }}</b> {{ r.text }}</p>
        </template>
      </div>
      <PassButton v-if="!onlyWatching" />
    </aside>

    <DiceRoll />
    <div v-if="!store.connected" class="status bad">Reconnecting to the server…</div>

    <div v-if="open" class="veil" @click.self="open = null">
      <ChatPanel v-if="open.type === 'chat'" class="cm-chat" @close="open = null" />
      <GamePlayers v-else-if="open.type === 'players'" @close="open = null" />
      <div v-else-if="open.type === 'zone'" class="modal cm-pile"><h2>{{ pile.title }} · {{ pile.cards.length }}</h2>
        <div class="cardgrid" data-pad-row><CardTile v-for="c in pile.cards" :key="c.id" :card="c" @click="chooseInPile(c)" /><div v-if="!pile.cards.length" class="empty">Empty.</div></div>
        <div class="foot"><button @click="open = null">Close</button></div></div>
      <div v-else-if="open.type === 'log'" class="modal"><h2>Game log</h2>
        <div class="cm-log"><div v-for="(line, i) in [...(game?.log ?? [])].reverse()" :key="i">{{ line }}</div></div>
        <div class="foot"><button @click="open = null">Close</button></div></div>
      <div v-else-if="open.type === 'concede'" class="modal"><h2>Concede this game?</h2>
        <div class="foot"><button data-pad-home @click="open = null">Keep playing</button><button @click="concede(); open = null">Concede</button></div></div>
      <div v-else-if="open.type === 'endGame'" class="modal"><h2>End this game for everyone?</h2>
        <div class="foot"><button data-pad-home @click="open = null">Keep playing</button><button @click="endGame(); open = null">End game</button></div></div>
      <nav v-else class="modal cm-menu"><h2>Menu</h2>
        <button data-pad="b" data-pad-home @click="open = null">Resume</button>
        <button :aria-pressed="store.settings.fullControl" @click="store.settings.fullControl = !store.settings.fullControl; saveSettings()">Full control: {{ store.settings.fullControl ? 'on' : 'off' }}</button>
        <button :aria-pressed="store.settings.sound" @click="store.settings.sound = !store.settings.sound; saveSettings()">Sound: {{ store.settings.sound ? 'on' : 'off' }}</button>
        <button @click="open = { type: 'log' }">Game log</button>
        <button v-for="c in rules" :key="c.id" @click="zoomed = c">{{ c.name }}</button>
        <button v-if="store.lobby && leads()" @click="open = { type: 'players' }">Players</button>
        <button @click="switchUi('main')">Mouse and keyboard view</button>
        <button v-if="!onlyWatching" @click="open = { type: 'concede' }">Concede</button>
        <button v-if="mayEnd" @click="open = { type: 'endGame' }">End game</button>
        <button v-if="mayLeave" @click="store.screen = 'menu'">Leave the table</button>
      </nav>
    </div>
    <CardZoom v-if="zoomed" :card="zoomed" @close="zoomed = null" />
    <div v-if="store.gameOver && !tableAfter && !store.asks.length" class="endscreen" :class="endKind">
      <button class="viewbf" @click="tableAfter = true">View Battlefield</button>
      <GameEnd :end-kind="endKind" @done="tableAfter = false" />
    </div>
    <button v-if="store.gameOver && tableAfter" class="primary cm-result" @click="tableAfter = false">The result</button>
  </div>
</template>
