<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';
import { store } from '../store.js';
import { desktop } from './desktop.js';
import { parseFork, forkRows, building, buildFraction, runningLine } from './forks.js';
import { confirmed } from './confirm.js';

// Options → Forge Engine, in the desktop app: which Forge its server runs on (forks.js). Each
// is downloaded and built once, on request. Using a built one starts the server again on it.
const forks = ref(null);
const problem = ref('');
const rows = computed(() => forkRows(forks.value));
const busy = computed(() => building(forks.value));
const repoText = ref('');
const refText = ref('');
const typed = computed(() => (repoText.value.trim() ? parseFork(repoText.value, refText.value) : null));
const inGame = computed(() => !!store.state && !store.gameOver && !store.state.board?.gameOver);
const running = computed(() => runningLine(forks.value));

let open = true;
const show = list => { if (open && list) forks.value = list; };
const tell = answer => answer.then(show, e => { problem.value = e.message; });
desktop.forks.onChange(show);
onMounted(() => tell(desktop.forks.list()));
onBeforeUnmount(() => { open = false; });

function buildFork(repo, ref) { problem.value = ''; tell(desktop.forks.build({ repo, ref })); }
function addTyped() {
  if (!typed.value || typed.value.error) return;
  buildFork(typed.value.repo, typed.value.ref);
  repoText.value = '';
  refText.value = '';
}
async function use(row) {
  const warn = inGame.value ? ' The game in progress ends.' : '';
  if (!await confirmed(`Start the server again on ${row.label}? It takes as long as starting the app.${warn}`)) return;
  tell(desktop.forks.use(row.key));
}
async function remove(row) {
  if (await confirmed(`Take ${row.repo} ${row.ref} off the list and delete its build?`)) tell(desktop.forks.remove({ repo: row.repo, ref: row.ref }));
}
const cancel = () => tell(desktop.forks.cancel());
const STATES = { building: 'Building', done: 'Built', failed: 'Failed', cancelled: 'Stopped' };
</script>

<template>
  <header class="mhead">
    <button class="mback" @click="store.screen = 'tiles'"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>Back</button>
    <h1>Forge Engine</h1>
    <span class="msub">Which Forge this app's rules engine is. Try a fork's changes before Forge takes them in.</span>
  </header>
  <div class="mbody fe">
    <section class="mpanel fe-panel" aria-label="Forks">
      <div v-if="!forks" class="mempty">{{ problem || 'Looking…' }}</div>
      <template v-else>
        <p v-if="problem" class="fe-error">{{ problem }}</p>
        <p v-if="!forks.available" class="fe-note">{{ forks.why }}</p>
        <p v-if="forks.restarting" class="fe-note" aria-live="polite">The server is starting again on the chosen Forge. This page reconnects when it is back.</p>
        <p v-else-if="running" class="msub">It runs on {{ running }}.</p>
        <ul class="fe-list">
          <li v-for="r in rows" :key="r.key" class="fe-row" :class="{ on: r.inUse }">
            <div class="fe-name">
              <b>{{ r.label }}</b>
              <span v-if="r.inUse" class="fe-chip">In use</span>
              <span v-else-if="r.chosen && !forks.restarting" class="fe-chip">Chosen · used from the next start</span>
              <div v-if="r.about" class="msub">{{ r.about }}</div>
              <div class="msub">{{ r.detail }}</div>
              <div v-if="r.build" class="fe-run" aria-live="polite">
                <div class="fe-runhead">
                  <span><b>{{ STATES[r.build.state] ?? r.build.state }}</b><template v-if="r.build.state === 'building' && r.build.label"> · {{ r.build.label }}</template></span>
                  <span v-if="r.build.steps && r.build.state === 'building'" class="msub">step {{ r.build.step }} of {{ r.build.steps }}</span>
                </div>
                <div v-if="r.build.state === 'building'" class="fe-meter"><span :style="{ width: `${100 * buildFraction(r.build)}%` }" /></div>
                <div v-if="r.build.state === 'failed'" class="fe-error">{{ r.build.error }}</div>
                <div v-else-if="r.build.state === 'building' && r.build.line" class="msub fe-line">{{ r.build.line }}</div>
              </div>
            </div>
            <div class="fe-actions">
              <button v-if="r.build?.state === 'building'" @click="cancel">Stop</button>
              <template v-else>
                <button v-if="r.canUse" class="primary" @click="use(r)">Use</button>
                <button v-if="!r.built" :disabled="!r.canBuild" @click="buildFork(r.repo, r.ref)">Download and build</button>
                <button v-else-if="!r.atCommit" :disabled="!r.canBuild" title="Build the branch's newest commit" @click="buildFork(r.repo, r.ref)">Update</button>
                <button v-if="r.canRemove" @click="remove(r)">Remove</button>
              </template>
            </div>
          </li>
        </ul>
      </template>
    </section>

    <section class="mpanel fe-panel" aria-label="Another fork">
      <strong>Another fork</strong>
      <label class="fe-field">Repository
        <input v-model="repoText" placeholder="owner/forge or a github.com address" aria-label="Repository" @keydown.enter="addTyped">
      </label>
      <label class="fe-field">Branch, tag or commit
        <input v-model="refText" placeholder="master" aria-label="Branch, tag or commit" @keydown.enter="addTyped">
      </label>
      <div v-if="typed?.error" class="fe-error">{{ typed.error }}</div>
      <div class="fe-actions">
        <button class="primary" :disabled="!forks?.available || busy || !typed || !!typed.error" @click="addTyped">Download and build</button>
      </div>
      <p class="msub">Game Night downloads the fork from GitHub and builds Forge and Socket Forge from it, once: a minute or two, and about half a gigabyte on disk. After that, switching to it only starts Forge again.</p>
      <p class="msub">Socket Forge is written for Forge {{ forks?.pinned ?? 'as pinned' }}. A fork based on a much newer Forge may not build against it; the build says so when that happens.</p>
    </section>
  </div>
</template>

<style scoped>
.fe { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(280px, 1fr); gap: 16px; align-items: start; }
.fe-panel { display: flex; flex-direction: column; gap: 12px; padding: 16px; }
.fe-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.fe-row { display: flex; gap: 12px; justify-content: space-between; align-items: flex-start; padding: 10px 12px; border-radius: 6px; background: rgba(255, 255, 255, .04); }
.fe-row.on { outline: 1px solid var(--gold, #d4a640); }
.fe-name { display: flex; flex-direction: column; gap: 4px; min-width: 0; flex: 1; }
.fe-chip { align-self: flex-start; padding: 1px 8px; border: 1px solid currentColor; border-radius: 10px; font-size: .8em; }
.fe-actions { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
.fe-run { display: flex; flex-direction: column; gap: 6px; margin-top: 4px; }
.fe-runhead { display: flex; justify-content: space-between; gap: 12px; }
.fe-meter { height: 8px; border-radius: 4px; background: rgba(255, 255, 255, .12); overflow: hidden; }
.fe-meter > span { display: block; height: 100%; background: var(--gold, #d4a640); transition: width .3s; }
.fe-line { overflow-wrap: anywhere; font-family: ui-monospace, monospace; font-size: .85em; }
.fe-error { color: #ff8a80; overflow-wrap: anywhere; }
.fe-note { margin: 0; }
.fe-field { display: flex; flex-direction: column; gap: 4px; }
@media (max-width: 760px) { .fe { grid-template-columns: 1fr; } }
</style>
