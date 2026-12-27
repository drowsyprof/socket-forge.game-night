<script setup>
import { clickCard, clickPlayer } from './seatActions.js';
import { savePersonal } from '../app/actions.js';
import { garrukLoyalty, isGarrukPlayer } from '../modes/garruk.js';
import { isHordePlayer } from '../modes/horde.js';
import { ROLES, bangOf, roleOf, roleName } from '../modes/bang.js';
import { computed, ref, watch } from 'vue';
import { store } from '../store.js';
import { fileUrl } from '../connection.js';
import { isWatching } from './match.js';
import { game, meId, targetSet, chosenSet, playerColor, PHASES, commanderTax, commanderDamage } from './game.js';
import CardTile from '../cards/CardTile.vue';
import HandBacks from './HandBacks.vue';
import TurnFire from './TurnFire.vue';
import { commandPieces, pieceLabel, rulesCards, variantDecks } from '../lobby/variants.js';
import { stepTip } from './controls.js';
import { canYieldTo, yieldsTo } from './yields.js';
import { yieldUntil } from './priority.js';
import { portraitTags } from './waiting.js';

// A player at the center of their edge, Arena-style: portrait, life badge, the turn's phase
// markers on either side (click one to stop there), and for opponents their hand as card backs.
// compact (4+ players, boards side by side): just the portrait row. The column shows the hand
// below the name, and hovering the face shows the commander instead of a card beside it.
const props = defineProps({ player: { type: Object, required: true }, mine: Boolean, compact: Boolean, hoverCard: { type: Object, default: null } });
// rules: the player's rules chip was clicked, to open the panel with their format's rules cards.
const emit = defineEmits(['rules']);
const refId = computed(() => 'player:' + props.player.id);
// BANG! Magic: the player's role, where this seat may see it (bang.js).
const bangRole = computed(() => roleOf(bangOf(store.mode.notes), props.player.id));
const target = computed(() => targetSet.value.has(refId.value));
const chosen = computed(() => chosenSet.value.has(refId.value));
const valid = computed(() => target.value && !chosen.value);
const active = computed(() => game.value?.activePlayer === props.player.id);
const deciding = computed(() => (props.player.waiting || props.player.priority) && !props.player.lost);

// My markers set stops for my turns; an opponent's set stops for their turns.
const key = computed(() => props.mine ? 'mine' : 'theirs');
const stops = computed(() => store.settings.stops[key.value]);
const left = PHASES.slice(0, 6), right = PHASES.slice(6);
function toggle(id) {
  const set = new Set(store.settings.stops[key.value]);
  set.has(id) ? set.delete(id) : set.add(id);
  store.settings.stops = { ...store.settings.stops, [key.value]: [...set] };
  savePersonal();
}
// Right-click or hold a diamond: Forge's yield marker, passing everything until that step of this
// player's turn (yields.js). The diamond of the step the seat's yield stops at is marked.
const mayYield = id => !isWatching() && !props.player.lost && canYieldTo(id) && !!game.value?.turn;
const yieldHere = id => yieldsTo(store.state?.yield, props.player.id, id);
let holdTimer = null, held = false;
function yieldTo(id) { if (mayYield(id)) yieldUntil(props.player.id, id); }
function holdStart(id, e) {
  held = false;
  if (e.pointerType === 'mouse') return; // a mouse right-clicks instead
  clearTimeout(holdTimer);
  holdTimer = setTimeout(() => { held = true; yieldTo(id); }, 550);
}
function holdEnd() { clearTimeout(holdTimer); }
function clickMark(id) { if (held) { held = false; return; } toggle(id); }
const markTip = (id, name, now) => stepTip(name, { mine: props.mine, player: props.player.name, stop: stops.value.includes(id), now, yieldable: mayYield(id), yieldHere: yieldHere(id) });
// The label over a diamond while the pointer is on it.
const tipFor = ref(null);
const tip = computed(() => tipFor.value && markTip(tipFor.value[0], tipFor.value[1], active.value && game.value?.phase === tipFor.value[0]));
// Whose turn it is (on the active player's portrait) and whether the game waits on this player (waiting.js).
// Options → Accessibility's turn and priority markers; off, the step's name under the active portrait.
const markers = computed(() => !!store.settings.turnMarkers);
const tags = computed(() => portraitTags(game.value, props.player, meId.value));
const current = computed(() => active.value ? PHASES.find(([id]) => id === game.value?.phase)?.[1] : null);

// Floating life changes over the badge.
const deltas = ref([]);
let deltaId = 0;
watch(() => props.player.life, (n, o) => {
  if (o == null || n === o) return;
  const id = ++deltaId;
  deltas.value.push({ id, n: n - o });
  setTimeout(() => { deltas.value = deltas.value.filter(d => d.id !== id); }, 1400);
});
function click() { if (target.value) clickPlayer(props.player.id); }

// Commander games: commanders waiting in the command zone sit beside the portrait (click to cast),
// and commander damage this player has taken shows by the life badge. 21 from one commander loses.
const inCommand = computed(() => (props.player.zones.Command ?? []).filter(c => (props.player.commanders ?? []).includes(c.id)));
const cmdDamage = computed(() => commanderDamage(props.player));
// Counters on the player. Ten poison counters lose the game.
const counters = computed(() => Object.entries(props.player.counters ?? {}).filter(([, n]) => n > 0)
  .map(([name, n]) => ({ name, n, poison: /poison/i.test(name) })));
function castCommander(c) { clickCard(c.id); }
// Forge's variants: the plane, schemes, Vanguard avatar and planar die in the command zone (click
// one to use it, as a commander), and the scheme and planar decks left.
const pieces = computed(() => commandPieces(props.player));
const decksLeft = computed(() => variantDecks(props.player));
// A format's rules cards (the Horde's) don't sit beside the portrait: a chip opens them in a panel.
const rules = computed(() => rulesCards(props.player));
</script>

<template>
  <div class="portrait" :class="{ mine, compact, active, deciding, valid, chosen, markers, out: player.lost }">
    <HandBacks v-if="!mine && !compact" :player="player" />
    <div v-if="tip" class="steptip">{{ tip }}</div>
    <div class="phasemarks left">
      <span v-for="[id, name] in left" :key="id" class="mark" :class="{ cur: active && game?.phase === id, stop: stops.includes(id), yieldto: yieldHere(id) }" :aria-label="markTip(id, name)" @mouseenter="tipFor = [id, name]" @mouseleave="tipFor = null; holdEnd()" @click.stop="clickMark(id)" @contextmenu.prevent.stop="yieldTo(id)" @pointerdown="holdStart(id, $event)" @pointerup="holdEnd" @pointercancel="holdEnd"></span>
    </div>
    <div class="face" :data-avatar="player.id" :data-hover-card="hoverCard?.id" :style="{ '--pc': playerColor(player.id) }" @click="click">
      <!-- Whose turn it is: their portrait burns. -->
      <TurnFire v-if="active && !player.lost" />
      <img v-if="player.avatar" class="avatar" :class="{ pixel: player.pixelArt }" :src="fileUrl(player.avatar)" alt="" draggable="false">
      <span v-if="bangRole" class="rolebadge" :class="bangRole">{{ ROLES[bangRole].badge }} {{ roleName(bangRole) }}</span>
      <span v-else-if="!player.avatar" class="initial">{{ player.name[0] }}</span>
      <!-- Garruk's player (Hunted by Garruk): Garruk the Slayer's loyalty is what counts on that side. -->
      <div v-if="isGarrukPlayer(player)" class="lifebadge horde" title="Garruk the Slayer's loyalty: bring it to 0 to win">
        <b :key="garrukLoyalty(player)" class="lifenum">{{ garrukLoyalty(player) }}</b>
      </div>
      <!-- The Horde has no life total: damage dealt to it mills its library. -->
      <div v-else-if="isHordePlayer(player)" class="lifebadge horde" title="The Horde has no life total: damage dealt to it mills its library">
        <b class="lifenum">{{ player.counts?.Library ?? 0 }}</b>
      </div>
      <div v-else class="lifebadge" :class="{ low: player.life <= 5 }">
        <b :key="player.life" class="lifenum">{{ player.life }}</b>
        <span v-for="d in deltas" :key="d.id" class="delta" :class="d.n < 0 ? 'loss' : 'gain'">{{ d.n > 0 ? '+' : '' }}{{ d.n }}</span>
      </div>
    </div>
    <div class="phasemarks right">
      <span v-for="[id, name] in right" :key="id" class="mark" :class="{ cur: active && game?.phase === id, stop: stops.includes(id), yieldto: yieldHere(id) }" :aria-label="markTip(id, name)" @mouseenter="tipFor = [id, name]" @mouseleave="tipFor = null; holdEnd()" @click.stop="clickMark(id)" @contextmenu.prevent.stop="yieldTo(id)" @pointerdown="holdStart(id, $event)" @pointerup="holdEnd" @pointercancel="holdEnd"></span>
    </div>
    <div v-if="pieces.length && !compact" class="cmdzone pieces">
      <div v-for="c in pieces" :key="c.id" class="cmdcard" :class="`piece-${c.piece}`" :title="pieceLabel(c)">
        <!-- Forge has no picture for the planar die (its token key "planechase"): it gets its own button. -->
        <button v-if="c.piece === 'planarDie'" class="planardie" :aria-label="pieceLabel(c)" @click="castCommander(c)">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 2 21 7v10l-9 5-9-5V7z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" /><path d="M12 7.5 13.2 11h3.3l-2.7 2 1 3.4-2.8-2-2.8 2 1-3.4-2.7-2h3.3z" fill="currentColor" /></svg>
          <span>Roll</span>
        </button>
        <CardTile v-else :card="c" variant="tile" @click="castCommander(c)" />
      </div>
    </div>
    <!-- Right of the portrait, in one row: commanders waiting in the command zone, then counters. -->
    <div v-if="(inCommand.length && !compact) || counters.length || decksLeft.length || player.archenemy || player.horde || player.garruk || rules.length" class="pside">
      <div v-if="inCommand.length && !compact" class="cmdzone">
        <div v-for="c in inCommand" :key="c.id" class="cmdcard" :title="`${c.name}, in the command zone${commanderTax(c) ? `. Commander tax: {${commanderTax(c)}} more` : ''}`">
          <CardTile :card="c" variant="tile" @click="castCommander(c)" />
          <span v-if="commanderTax(c)" class="tax">+{{ commanderTax(c) }}</span>
        </div>
      </div>
      <div v-if="counters.length || decksLeft.length || player.archenemy || player.horde || player.garruk || rules.length" class="pcounters vdecks">
        <span v-if="player.archenemy" class="arch" title="The archenemy: a scheme deck, against everyone else">Archenemy</span>
        <span v-if="player.garruk" class="arch" title="Garruk has no deck: he is his side. His badge shows his loyalty: attack him and bring it to 0 to win. His player can't be attacked or targeted.">Garruk</span>
        <span v-if="player.horde" class="arch" title="The Horde plays itself. Its badge shows the cards left in its library: empty it and clear its creatures to win.">Horde</span>
        <span v-if="rules.length" class="ruleschip" role="button" :title="`${rules.length} rules card${rules.length > 1 ? 's' : ''} in the command zone: click to read them`" @click.stop="emit('rules')">Rules {{ rules.length }}</span>
        <span v-for="d in decksLeft" :key="d.zone" :title="`${d.n} cards left in the ${d.label.toLowerCase()} deck`">{{ d.label }} {{ d.n }}</span>
        <span v-for="c in counters" :key="c.name" :class="{ poison: c.poison, high: c.poison && c.n >= 7 }"
          :title="`${c.n} ${c.name} counter${c.n > 1 ? 's' : ''}${c.poison ? '. Ten lose the game.' : ''}`">{{ c.poison ? '☠' : c.name }} {{ c.n }}</span>
      </div>
    </div>
    <div v-if="cmdDamage.length" class="cmddmg">
      <span v-for="d in cmdDamage" :key="d.card.id" :class="{ high: d.n >= 15 }" :style="{ '--pc': d.owner ? playerColor(d.owner.id) : '#888' }"
        :title="`${d.n} commander damage from ${d.card.name}${d.owner ? ` (${d.owner.name})` : ''}. 21 loses.`">♛ {{ d.n }}</span>
    </div>
    <div v-if="!markers && current && !compact" class="phasename">{{ current }}</div>
    <div v-if="markers && (tags.turn || tags.wait)" class="ptags">
      <span v-if="tags.turn" class="turntag">{{ tags.turn }}<small v-if="tags.step && !compact">{{ tags.step }}</small></span>
      <span v-if="tags.wait" class="waittag" :class="{ me: tags.wait === 'Your move' }">{{ tags.wait }}</span>
    </div>
    <div v-if="mine" class="handcount" :data-pile="`${player.id}:Hand`"></div>
  </div>
</template>
