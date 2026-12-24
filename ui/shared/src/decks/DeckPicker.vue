<script setup>
import { ref, computed, watch } from 'vue';
import { store } from '../store.js';
import { cardImage } from '../cards/images.js';
import { choose, closeGallery } from './gallery.js';
import { artOf, deckById, pipsOf } from './decks.js';
import { inBrowser } from './browserDecks.js';
import { acceptsOf, formatName, saveAccept, savedAccept, standing } from './deckFormats.js';
import { creditLine, matchesQuery } from './deckList.js';
import FormatChooser from './FormatChooser.vue';
import { keepsHere, newDeck, openDeck } from './deckScreens.js';

// The deck gallery (gallery.js says what it shows and who gets the deck): the decks it takes, filtered
// by source, color and search, with the chosen one shown large beside the grid. A deck can be edited,
// copied or made from here, and the editor gives the deck it saved to whoever asked for one.
const gallery = computed(() => store.gallery);
// The formats whose decks it lists, where the player can choose them. They are kept for next time.
const accepts = computed(() => acceptsOf(gallery.value));
const accept = ref(savedAccept(gallery.value));
const formatsOpen = ref(false);
function changeAccept(list) { accept.value = list; saveAccept(gallery.value, list); }
const acceptWords = computed(() => accept.value?.map(formatName).join(', ') ?? '');

const decks = computed(() => store.decks.filter(d => gallery.value.takes(d, accept.value)));
const sources = computed(() => [...new Set(decks.value.map(d => d.source))]);
const chosenId = ref(gallery.value.chosen);
const chosen = computed(() => deckById(chosenId.value));
const source = ref(chosen.value?.source ?? gallery.value.source);
watch(sources, list => { if (list.length && !list.includes(source.value)) source.value = list[0]; }, { immediate: true });

const query = ref('');
const colors = ref([]);
const COLORS = [['W', 'White'], ['U', 'Blue'], ['B', 'Black'], ['R', 'Red'], ['G', 'Green']];
function toggleColor(c) { colors.value = colors.value.includes(c) ? colors.value.filter(x => x !== c) : [...colors.value, c]; }
const matching = computed(() => decks.value.filter(d => d.source === source.value
  && matchesQuery(d, query.value.trim().toLowerCase()) && colors.value.every(c => (d.colors ?? '').includes(c))));
// Forge has hundreds of precons; the grid shows the first ones and says so.
const LIMIT = 200;
const shown = computed(() => matching.value.slice(0, LIMIT));

const art = d => { const card = artOf(d); return card && cardImage(card, 'art_crop'); };
const colorName = d => (d.colors || '').split('').map(c => COLORS.find(x => x[0] === c)?.[1]).filter(Boolean).join(', ') || 'Colorless';
// Whether a deck is legal in a format it is for here. Forge says so in its list, but not for a format
// of ours, which the game checks itself (decks.js `unknown`).
const wanted = d => standing(d, accept.value ?? (gallery.value.formats.length ? gallery.value.formats : d.formats));
const notYet = d => { const { for: fits, ok } = wanted(d); return fits.length > 0 && !ok.length && !fits.some(c => d.unknown.includes(c)); };
const verdict = (d, c) => (d.unknown.includes(c) ? '?' : d.valid.includes(c) ? '✓' : '✗');

// ---------- Making and changing decks ----------
const own = d => (keepsHere() ? inBrowser(d.id) : d.editable || d.campaign);
const where = computed(() => (keepsHere() ? 'Kept in this browser.' : "Kept with Forge's decks."));
function makeDeck(importing = false) { newDeck(gallery.value.kind, { importing, gallery: gallery.value, formats: gallery.value.formats }); }
function edit(d) { openDeck(d.id, { copy: !own(d), gallery: gallery.value }); }
</script>

<template>
  <header class="mhead">
    <button class="mback" @click="closeGallery">Back</button>
    <h1>{{ gallery.title }}</h1>
    <span class="msub">{{ gallery.sub }}</span>
    <div v-if="gallery.extra.length" class="mright mseg" role="group" aria-label="Other choices">
      <button v-for="[id, label, about] in gallery.extra" :key="id" :title="about" @click="choose(id)">{{ label }}</button>
    </div>
    <div v-if="accepts && accepts.offer.length > 1" class="gal-formats" :class="{ mright: !gallery.extra.length }">
      <button class="chip" :aria-expanded="formatsOpen" title="Which formats' decks this game takes" @click="formatsOpen = !formatsOpen">Decks for: {{ acceptWords }}</button>
      <div v-if="formatsOpen" class="mpanel gal-formatspop">
        <div class="msub">List the decks made for these formats. A deck says which formats it is for in the deck editor.</div>
        <FormatChooser :offer="accepts.offer" :model-value="accept ?? []" label="Formats whose decks this game takes" @update:model-value="changeAccept" />
        <button @click="formatsOpen = false">Done</button>
      </div>
    </div>
  </header>
  <div class="mbody">
    <section class="gal" aria-label="Decks">
      <div class="gal-bar">
        <input v-model="query" type="search" placeholder="Search decks or commanders" aria-label="Search decks">
        <div role="group" aria-label="Colours" style="display: flex; gap: 6px">
          <button v-for="[c, name] in COLORS" :key="c" class="cpip" :class="colors.includes(c) ? ['mpip', c] : ''" :aria-label="name" :aria-pressed="colors.includes(c)" @click="toggleColor(c)">{{ c }}</button>
        </div>
      </div>
      <div class="gal-bar" role="group" aria-label="Source">
        <button v-for="s in sources" :key="s" class="chip" :class="{ on: s === source }" :aria-pressed="s === source" @click="source = s">{{ s }}</button>
        <span v-if="matching.length > LIMIT" class="msub">Showing {{ LIMIT }} of {{ matching.length }}. Search to narrow.</span>
        <span style="margin-left: auto; display: flex; gap: 6px">
          <button class="chip" :title="where" @click="makeDeck()">New deck</button>
          <button class="chip" :title="`Paste a decklist. ${where}`" @click="makeDeck(true)">Import…</button>
        </span>
      </div>
      <div v-if="!store.decks.length" class="mempty">Loading decks…</div>
      <div v-else-if="!decks.length" class="mempty">No decks{{ accept ? ` for ${acceptWords}. Choose more formats, or make` : ' that fit. Make' }} one with New deck.</div>
      <div v-else-if="!shown.length" class="mempty">No deck matches.</div>
      <div v-else class="gal-grid">
        <button v-for="(d, i) in shown" :key="d.id" class="gal-deck" :data-pad-home="i ? null : ''" :class="{ on: d.id === chosenId }" :aria-pressed="d.id === chosenId"
          @click="chosenId = d.id" @dblclick="choose(d.id)">
          <div class="mart"><img v-if="art(d)" :src="art(d)" alt="" loading="lazy" draggable="false" @error="e => e.target.remove()"></div>
          <span v-if="notYet(d)" class="gal-notyet" title="Not legal yet in the formats it is for here">Not legal yet</span>
          <span class="gal-name"><span>{{ d.name }}<span v-if="creditLine(d)" class="gal-credit">{{ creditLine(d) }}</span></span><span class="pips"><span v-for="c in pipsOf(d)" :key="c" class="mpip" :class="c">{{ c }}</span></span></span>
        </button>
      </div>
    </section>
    <aside class="mpanel gal-side" aria-label="Chosen deck">
      <template v-if="chosen">
        <div class="mart"><img v-if="art(chosen)" :src="art(chosen)" alt="" draggable="false" @error="e => e.target.remove()"></div>
        <div>
          <div class="mtag">{{ chosen.campaign ? `${chosen.campaign.character} · ${chosen.campaign.label}` : chosen.source }}</div>
          <div class="gal-title">{{ chosen.name }}</div>
          <div v-if="creditLine(chosen)" class="msub gal-credits">{{ creditLine(chosen) }}</div>
        </div>
        <div v-if="chosen.colors != null" class="gal-meta"><span class="pips"><span v-for="c in pipsOf(chosen)" :key="c" class="mpip big" :class="c">{{ c }}</span></span>{{ colorName(chosen) }} · {{ chosen.cards }} cards</div>
        <div v-if="chosen.commanders" class="gal-meta">Commander: {{ chosen.commanders.join(' + ') }}</div>
        <div v-if="chosen.keyCard && !chosen.commanders" class="gal-meta">Key card: {{ chosen.keyCard.name }}</div>
        <div v-if="chosen.formats?.length" class="gal-meta gal-for">For:
          <span v-for="c in chosen.formats" :key="c" class="chip" :class="{ ok: verdict(chosen, c) === '✓', bad: verdict(chosen, c) === '✗' }">{{ verdict(chosen, c) }} {{ formatName(c) }}</span>
        </div>
        <div v-if="notYet(chosen)" class="msub">Not legal yet in {{ wanted(chosen).for.map(formatName).join(' or ') }}. You can still choose it: the game says so, and its leader can allow it.</div>
        <div v-if="gallery.note" class="msub">{{ gallery.note }}</div>
        <div class="gal-go"><button class="primary" @click="choose(chosen.id)">Choose this deck</button></div>
        <div class="gal-go"><button :title="where" @click="edit(chosen)">{{ own(chosen) ? 'Edit deck' : 'Edit a copy' }}</button></div>
      </template>
      <div v-else class="mempty">Pick a deck to see it here.</div>
    </aside>
  </div>
</template>

<style scoped>
.gal-credit { display: block; font: 400 11px/1.3 system-ui, -apple-system, "Segoe UI", sans-serif; font-variant: normal; text-transform: none; letter-spacing: 0; opacity: .75; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.gal-formats { position: relative; }
.gal-formatspop { position: absolute; right: 0; top: calc(100% + 6px); z-index: 30; width: min(560px, 90vw); display: flex; flex-direction: column; gap: 10px; padding: 14px; }
.gal-deck { position: relative; }
.gal-notyet { position: absolute; top: 6px; left: 6px; z-index: 1; padding: 2px 6px; border-radius: 4px; font-size: 11px; background: rgba(0, 0, 0, .72); color: #f3b3ad; }
.gal-for { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
.gal-for .chip { font-size: 12px; padding: 2px 8px; min-height: 0; }
.gal-for .chip.ok { color: var(--ok, #6aa84f); }
.gal-for .chip.bad { color: var(--bad, #c0504d); }
</style>
