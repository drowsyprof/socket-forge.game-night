<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { cardsById, game } from './game.js';
import { store } from '../store.js';
import { seatCardHeight, hoverCommander } from './layout.js';
import Portrait from './Portrait.vue';
import Battlefield from './Battlefield.vue';
import WaitingRow from './WaitingRow.vue';

// A board in a side strip (layout.js arrange): a teammate's, or an opponent's at a four-player table.
// It is drawn upright in its own frame, its owner's edge (lands, then portrait and name) at the bottom,
// then turned so that edge faces out: turn 90 for the left strip, 270 for the right. Unturned (the ally
// column), the portrait and name go on top. Its cards are sized to the box (seatCardHeight).
const props = defineProps({ player: { type: Object, required: true }, team: { type: String, default: 'ally' }, turn: { type: Number, default: 0 }, base: { type: Number, default: 96 } });
const emit = defineEmits(['zone']);

const el = ref(null);
const size = ref({ w: 0, h: 0 });
let observer = null;
onMounted(() => {
  const read = () => { if (el.value) size.value = { w: el.value.clientWidth, h: el.value.clientHeight }; };
  read();
  if (typeof ResizeObserver === 'function') { observer = new ResizeObserver(read); observer.observe(el.value); }
});
onBeforeUnmount(() => observer?.disconnect());

const turned = computed(() => props.turn % 180 !== 0);
// The upright frame: a turned board's width is the strip's height.
const frame = computed(() => turned.value ? { w: size.value.h, h: size.value.w } : { w: size.value.w, h: size.value.h });
const ch = computed(() => seatCardHeight(frame.value.w, frame.value.h, props.base));
const innerStyle = computed(() => {
  const { w, h } = frame.value;
  if (!w || !h) return { visibility: 'hidden' };
  const style = { width: w + 'px', height: h + 'px', '--ch': ch.value + 'px', '--chs': ch.value * 0.6 + 'px' };
  if (turned.value) Object.assign(style, { left: (size.value.w - w) / 2 + 'px', top: (size.value.h - h) / 2 + 'px', transform: `rotate(${props.turn}deg)` });
  return style;
});
const role = computed(() => props.team === 'ally' ? 'Teammate' : 'Opponent');
</script>

<template>
  <div ref="el" class="seatboard" :class="['t-' + team, { turned, onturn: store.settings.turnMarkers && !player.lost && (game?.activePlayer === player.id || (game?.activeTeam ?? []).includes(player.id)) }]">
    <div class="seatin" :class="{ headfirst: !turned }" :style="innerStyle" :data-turn="turned ? turn : null">
      <Battlefield :player="player" mate class="seatfield" @zone="z => emit('zone', z)" />
      <div class="seathead">
        <Portrait :player="player" compact :hover-card="hoverCommander(player, cardsById)" />
        <div class="seattag"><b>{{ player.name }}</b><span>{{ role }} · {{ player.counts.Hand }} in hand · <a v-if="player.zones.Library?.length" @click="emit('zone', 'Library')">{{ player.counts.Library }} library</a><template v-else>{{ player.counts.Library }} library</template> ·
          <a @click="emit('zone', 'Graveyard')">graveyard {{ player.counts.Graveyard }}</a> · <a @click="emit('zone', 'Exile')">exile {{ player.counts.Exile }}</a><template v-if="player.counts.Command"> ·
          <a @click="emit('zone', 'Command')">command {{ player.counts.Command }}</a></template></span></div>
        <WaitingRow :player="player" class="inseat" />
      </div>
    </div>
  </div>
</template>
