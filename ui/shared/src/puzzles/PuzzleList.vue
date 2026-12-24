<script setup>
import { ref, computed, watch } from 'vue';
import { store } from '../store.js';
import { attempt } from '../connection.js';
import { startPuzzle } from './actions.js';
import { cardImage } from '../cards/images.js';
import { difficultiesOf, filterPuzzles, goalLine, paragraphs, rarityClass, puzzleArt, goalBadge, splitName } from './puzzles.js';
import SceneChoice from '../lobby/SceneChoice.vue';

// Forge's puzzles (store.puzzles, from the server's puzzles message), in Forge's order: unsolved
// first, then by name. Each is a tile: art from a card on its board (the server's cards), its
// difficulty as a rarity colour, its goal and turn limit, and a seal once solved. Search and filter
// by difficulty; the chosen puzzle's goal and description show beside the tiles, with the button
// that starts it against Forge's AI.
const query = ref('');
const difficulty = ref('all');
const unsolved = ref(false);
const all = computed(() => store.puzzles ?? []);
const difficulties = computed(() => difficultiesOf(all.value));
const shown = computed(() => filterPuzzles(all.value, { query: query.value, difficulty: difficulty.value, unsolved: unsolved.value }));
const chosenId = ref(null);
const chosen = computed(() => all.value.find(p => p.id === chosenId.value) ?? null);
watch(shown, list => { if (!chosen.value && list.length) chosenId.value = list[0].id; }, { immediate: true });
const solved = computed(() => all.value.filter(p => p.completed).length);
const art = p => { const c = puzzleArt(p); return c && cardImage(c, 'art_crop'); };
const others = computed(() => (chosen.value?.cards ?? []).slice(1));
// The list arrives when asked; ask again after a reconnect.
watch(() => store.connected, c => { if (c && store.puzzles === null) attempt('listPuzzles'); }, { immediate: true });

// Line icons for the goals (puzzles.js goalBadge), drawn on a 24-unit grid.
const ICONS = {
  crown: 'M3 19h18M4 16 3 7l5 4 4-7 4 7 5-4-1 9z',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  skull: 'M12 3a8 8 0 0 0-8 8c0 3 1.5 4.6 3 5.6V21h10v-4.4c1.5-1 3-2.6 3-5.6a8 8 0 0 0-8-8zM9 11.5h.01M15 11.5h.01M10.5 21v-2.5M13.5 21v-2.5',
  card: 'M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM12 8.5v7M8.5 12h7',
  hand: 'M14 3h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5M9 17l5-5-5-5M14 12H3',
  hourglass: 'M6 3h12M6 21h12M7 3c0 6 10 6 10 9s-10 3-10 9M17 3c0 6-10 6-10 9s10 3 10 9',
  check: 'M5 12.5l4.5 4.5L19 7',
};
</script>

<template>
  <header class="mhead">
    <button class="mback" @click="store.screen = 'menu'"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>Back</button>
    <h1>Puzzles</h1>
    <span class="msub">Forge's puzzles. Each sets up a board and gives you a goal; Forge's AI plays the other side.</span>
    <div v-if="all.length" class="mright pz-progress" :title="`${solved} of ${all.length} solved`">
      <span class="pz-progress-text"><b>{{ solved }}</b> / {{ all.length }} solved</span>
      <span class="pz-meter"><span :style="{ width: `${(100 * solved) / all.length}%` }" /></span>
    </div>
  </header>
  <div class="mbody">
    <section class="gal" aria-label="Puzzles">
      <div class="gal-bar">
        <input v-model="query" type="search" placeholder="Search puzzles" aria-label="Search puzzles">
        <button class="chip" :class="{ on: unsolved }" :aria-pressed="unsolved" @click="unsolved = !unsolved">Unsolved only</button>
        <span class="msub">{{ shown.length }} of {{ all.length }}</span>
      </div>
      <div class="gal-bar" role="group" aria-label="Difficulty">
        <button class="chip" :class="{ on: difficulty === 'all' }" :aria-pressed="difficulty === 'all'" @click="difficulty = 'all'">All</button>
        <button v-for="d in difficulties" :key="d" class="chip pz-chip" :class="[rarityClass(d), { on: d === difficulty }]" :aria-pressed="d === difficulty" @click="difficulty = d">
          <span class="pz-gem" aria-hidden="true" />{{ d }}
        </button>
      </div>
      <div v-if="store.puzzles === null" class="mempty">Loading Forge's puzzles…</div>
      <div v-else-if="!all.length" class="mempty">Forge has no puzzles here.</div>
      <div v-else-if="!shown.length" class="mempty">No puzzle matches.</div>
      <div v-else class="pz-grid">
        <button v-for="p in shown" :key="p.id" class="pz-tile" :class="[rarityClass(p.difficulty), { on: p.id === chosenId, solved: p.completed }]"
          :aria-pressed="p.id === chosenId" :aria-label="`${p.name}. ${p.difficulty ?? 'No difficulty'}. ${goalLine(p)}${p.completed ? '. Solved' : ''}`"
          @click="chosenId = p.id" @dblclick="startPuzzle(p.id)">
          <div class="mart pz-art">
            <img v-if="art(p)" :src="art(p)" alt="" loading="lazy" draggable="false" @error="ev => ev.target.remove()">
            <svg v-else class="pz-blank" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="ICONS[goalBadge(p.goal).icon]" /></svg>
            <span class="pz-gem big" :title="p.difficulty ?? 'No difficulty'" />
            <span v-if="p.completed" class="pz-seal" title="Solved"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="ICONS.check" /></svg></span>
            <span class="pz-badges">
              <span class="pz-badge"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="ICONS[goalBadge(p.goal).icon]" /></svg>{{ goalBadge(p.goal).label }}</span>
              <span v-if="p.turns" class="pz-badge" :title="`Turn limit ${p.turns}`">Turn {{ p.turns }}</span>
            </span>
          </div>
          <div class="pz-text">
            <span v-if="splitName(p.name).series" class="pz-series">{{ splitName(p.name).series }}</span>
            <span class="pz-title">{{ splitName(p.name).title }}</span>
          </div>
        </button>
      </div>
    </section>
    <aside class="mpanel gal-side pz-side" :class="chosen && rarityClass(chosen.difficulty)" aria-label="Chosen puzzle">
      <template v-if="chosen">
        <div class="mart pz-hero">
          <img v-if="art(chosen)" :key="chosen.id" :src="art(chosen)" alt="" draggable="false" @error="ev => ev.target.remove()">
          <svg v-else class="pz-blank" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="ICONS[goalBadge(chosen.goal).icon]" /></svg>
          <span v-if="chosen.completed" class="pz-ribbon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="ICONS.check" /></svg>Solved</span>
          <span v-if="puzzleArt(chosen)" class="pz-credit">{{ puzzleArt(chosen).name }}</span>
        </div>
        <div>
          <div class="pz-rarity"><span class="pz-gem" aria-hidden="true" />{{ chosen.difficulty ?? 'Puzzle' }}<template v-if="splitName(chosen.name).series"> · {{ splitName(chosen.name).series }}</template></div>
          <div class="gal-title">{{ splitName(chosen.name).title }}</div>
        </div>
        <div class="pz-stats">
          <div class="pz-stat goal">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="ICONS[goalBadge(chosen.goal).icon]" /></svg>
            <div><span class="pz-stat-k">Goal</span><span class="pz-stat-v">{{ chosen.goalText }}</span></div>
          </div>
          <div v-if="chosen.turns" class="pz-stat turns">
            <div><span class="pz-stat-k">Turn limit</span><span class="pz-stat-n">{{ chosen.turns }}</span></div>
          </div>
        </div>
        <div class="pz-desc-wrap">
          <p v-for="(t, i) in paragraphs(chosen.description)" :key="i" class="pz-desc">{{ t }}</p>
          <p v-if="chosen.humanControl" class="pz-desc pz-note">You make every decision for your opponent too: Forge's AI doesn't play this one. Make sure your solution works whatever they choose.</p>
          <div v-if="others.length" class="pz-board">
            <span class="pz-stat-k">On the board</span>
            <div class="pz-thumbs">
              <div v-for="c in others" :key="c.name" class="mart pz-thumb" :title="c.name"><img :src="cardImage(c, 'art_crop')" :alt="c.name" loading="lazy" draggable="false" @error="ev => ev.target.remove()"></div>
            </div>
          </div>
        </div>
        <div class="gal-go">
          <SceneChoice />
          <button class="primary pz-start" :disabled="!store.connected" @click="startPuzzle(chosen.id)">{{ chosen.completed ? 'Play again' : 'Start puzzle' }}</button>
        </div>
      </template>
      <div v-else class="mempty">Pick a puzzle to see its goal here.</div>
    </aside>
  </div>
</template>

<style scoped>
/* Difficulty as a card's rarity: each class sets --r, the colour its gem, frame and glow use. */
.r-none { --r: var(--m-line); }
.r-common { --r: #a39d94; }
.r-uncommon { --r: #a9c4d6; }
.r-rare { --r: #e2bd5a; }
.r-mythic { --r: #ee6b2c; }
.r-special { --r: #b37fe6; }
:global(.mui.skin-minimal) .r-common { --r: #5e574d; }
:global(.mui.skin-minimal) .r-uncommon { --r: #5f7f95; }
:global(.mui.skin-minimal) .r-rare { --r: #b48a1f; }

.pz-gem { display: inline-block; width: 10px; height: 10px; flex: none; transform: rotate(45deg); border-radius: 2px;
  background: linear-gradient(135deg, color-mix(in srgb, var(--r) 55%, white), var(--r) 55%, color-mix(in srgb, var(--r) 60%, black)); box-shadow: 0 0 0 1px rgba(0,0,0,.5); }
.pz-gem.big { position: absolute; top: 10px; left: 10px; width: 14px; height: 14px; box-shadow: 0 0 0 2px rgba(0,0,0,.55), 0 0 10px color-mix(in srgb, var(--r) 70%, transparent); }
.mui .pz-chip { display: inline-flex; align-items: center; gap: 8px; }
.mui .pz-chip.on { border-color: var(--r); }

.pz-progress { gap: 10px; }
.pz-progress-text { color: var(--m-soft); font-size: 14px; white-space: nowrap; }
.pz-progress-text b { color: var(--m-text); }
.pz-meter { width: 140px; height: 6px; border-radius: 999px; background: var(--m-panel2); overflow: hidden; }
.pz-meter span { display: block; height: 100%; border-radius: inherit; background: var(--m-good); min-width: 2px; }

.pz-grid { flex: 1; min-height: 0; overflow-y: auto; display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 14px; align-content: start; grid-auto-rows: max-content; padding: 4px 8px 8px 4px; }
.mui .pz-tile { position: relative; display: flex; flex-direction: column; padding: 0; min-height: 0; border-radius: 10px; overflow: hidden; text-align: left;
  border: 2px solid color-mix(in srgb, var(--r) 45%, var(--m-line2)); background: var(--m-panel); color: var(--m-text); transition: transform .12s ease, box-shadow .12s ease, border-color .12s ease; }
.mui .pz-tile:hover:not(:disabled) { border-color: var(--r); transform: translateY(-2px); box-shadow: 0 8px 22px rgba(0,0,0,.45); }
.mui .pz-tile.on { border-color: var(--m-accent); background: var(--m-panel2); box-shadow: 0 0 0 1px var(--m-accent), 0 0 22px color-mix(in srgb, var(--r) 45%, transparent); }
.pz-art { position: relative; flex: none; aspect-ratio: 4 / 3; border-radius: 0; border-bottom: 3px solid var(--r); }
.pz-tile.solved .pz-art img { filter: saturate(.55) brightness(.8); }
.pz-blank { position: absolute; inset: 22% 30%; width: 40%; height: 56%; color: color-mix(in srgb, var(--r) 70%, var(--m-dim)); opacity: .8; }
.pz-seal { position: absolute; top: 8px; right: 8px; width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; background: var(--m-good); color: #08170b; box-shadow: 0 0 0 2px rgba(0,0,0,.45), 0 2px 8px rgba(0,0,0,.5); }
.pz-seal svg { width: 18px; height: 18px; }
.pz-badges { position: absolute; left: 0; right: 0; bottom: 0; display: flex; gap: 6px; flex-wrap: wrap; padding: 22px 8px 8px; background: linear-gradient(transparent, rgba(10,9,8,.85)); }
.pz-badge { display: inline-flex; align-items: center; gap: 5px; padding: 2px 8px; border-radius: 999px; background: rgba(18,16,14,.8); color: #efe9df; font-size: 12px; font-weight: 600; border: 1px solid rgba(255,255,255,.12); white-space: nowrap; }
.pz-badge svg { width: 13px; height: 13px; }
.pz-text { display: flex; flex-direction: column; gap: 2px; padding: 9px 11px 11px; }
.pz-series { font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: var(--m-faint); line-height: 1.35; }
.pz-title { font-weight: 600; line-height: 1.3; overflow-wrap: anywhere; }
.pz-tile.solved .pz-title { color: var(--m-soft); }

.pz-side { width: 400px; overflow: hidden; border: 2px solid color-mix(in srgb, var(--r, var(--m-line)) 55%, var(--m-line)); }
.pz-hero { position: relative; height: 200px; flex: none; border: 2px solid var(--r); box-shadow: 0 0 26px color-mix(in srgb, var(--r) 35%, transparent); }
.pz-ribbon { position: absolute; top: 12px; right: 12px; display: inline-flex; align-items: center; gap: 6px; padding: 4px 12px 4px 8px; border-radius: 999px; background: var(--m-good); color: #08170b; font-weight: 700; font-size: 13px; box-shadow: 0 2px 8px rgba(0,0,0,.5); }
.pz-ribbon svg { width: 15px; height: 15px; }
.pz-credit { position: absolute; left: 0; right: 0; bottom: 0; padding: 18px 10px 6px; font-size: 11px; color: #cfc6b8; background: linear-gradient(transparent, rgba(10,9,8,.8)); text-align: right; }
.pz-rarity { display: flex; align-items: center; gap: 8px; font-size: 12px; letter-spacing: .1em; text-transform: uppercase; color: var(--r); font-weight: 600; margin-bottom: 4px; }
.pz-rarity .pz-gem { width: 12px; height: 12px; }
.pz-stats { display: flex; gap: 10px; }
.pz-stat { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 8px; background: var(--m-panel2); border: 1px solid var(--m-line); }
.pz-stat.goal { flex: 1; min-width: 0; }
.pz-stat > svg { width: 26px; height: 26px; flex: none; color: var(--m-accent); }
.pz-stat > div { display: flex; flex-direction: column; min-width: 0; }
.pz-stat-k { font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: var(--m-faint); }
.pz-stat-v { font-weight: 600; line-height: 1.25; }
.pz-stat.turns { flex: none; justify-content: center; text-align: center; }
.pz-stat-n { font-family: var(--m-display); font-weight: 700; font-size: 26px; line-height: 1; color: var(--m-accent); }
.pz-desc-wrap { flex: 1 1 auto; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; padding-right: 4px; }
.pz-side .gal-go { margin-top: 0; flex: none; }
.pz-desc { margin: 0; line-height: 1.5; white-space: pre-line; color: var(--m-soft); }
.pz-note { padding: 8px 10px; border-left: 3px solid var(--m-accent); background: var(--m-panel2); border-radius: 4px; font-size: 14px; }
.pz-board { display: flex; flex-direction: column; gap: 6px; }
.pz-thumbs { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; }
.pz-thumb { aspect-ratio: 4 / 3; }
.mui .pz-start { min-height: 56px; font-size: 17px; letter-spacing: .02em; }
</style>
