<script setup>
import { computed, reactive, ref } from 'vue';
import { store } from '../store.js';
import { attempt, fileUrl } from '../connection.js';
import { cardImage } from '../cards/images.js';
import { basketAdd, basketItems, basketTotal, shopFilter } from './quest.js';
import { confirmed } from '../app/confirm.js';

// Forge's spell shop (QuestSpellShopScreen): buy cards, boosters and decks from the shop's list, sell
// from the collection at the shop's rate. Forge prices everything; a booster bought is opened and its
// cards shown (questCards).
const q = store.quest;
const side = ref('buy');
const text = ref('');
const kind = ref('');
const basket = reactive({});
const shop = computed(() => q.shop);
const items = computed(() => side.value === 'buy' ? shop.value?.shop ?? [] : shop.value?.owned ?? []);
const shown = computed(() => shopFilter(items.value, text.value, side.value === 'buy' ? kind.value : '').slice(0, 300));
const total = computed(() => basketTotal(basket, items.value));
const inBasket = computed(() => Object.values(basket).reduce((n, k) => n + k, 0));
function clear() { for (const k of Object.keys(basket)) delete basket[k]; }
function swap(s) { side.value = s; clear(); }
function go() { side.value === 'buy' ? attempt('questBuy', { items: basketItems(basket) }) : attempt('questSell', { items: basketItems(basket) }); clear(); }
async function extras() { if (await confirmed('Sell every card beyond a playset (Forge keeps four of each, one in a Commander quest)?')) attempt('questSellExtras'); }
const KINDS = [['', 'Everything'], ['card', 'Cards'], ['booster', 'Boosters'], ['tournament', 'Tournament packs'], ['fatpack', 'Fat packs'], ['box', 'Booster boxes'], ['precon', 'Decks']];
</script>

<template>
  <section>
    <div v-if="!shop" class="mempty">Opening the shop…</div>
    <template v-else>
      <div style="display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-bottom: 12px">
        <div class="mseg" role="group" aria-label="Buy or sell">
          <button :class="{ on: side === 'buy' }" @click="swap('buy')">Buy</button>
          <button :class="{ on: side === 'sell' }" @click="swap('sell')">Sell</button>
        </div>
        <input v-model="text" placeholder="Name or type" aria-label="Filter">
        <select v-if="side === 'buy'" v-model="kind" aria-label="Kind"><option v-for="[k, n] in KINDS" :key="k" :value="k">{{ n }}</option></select>
        <span class="grow msub">{{ shop.credits }} credits{{ side === 'sell' ? ` · the shop pays ${shop.sellPercent}%, at most ${shop.sellLimit} a card` : '' }}</span>
        <button v-if="side === 'sell'" @click="extras">Sell extras</button>
      </div>
      <div class="draft-cards">
        <div v-for="it in shown" :key="it.key" class="lim-card quest-item">
          <button v-if="it.kind === 'card'" class="draft-card" :title="`${it.name} · ${it.price} credits`" @click="basketAdd(basket, it)"><img :src="cardImage(it)" :alt="it.name" draggable="false"></button>
          <button v-else class="quest-product" :title="it.description ?? it.name" @click="basketAdd(basket, it)"><img v-if="it.image" class="quest-pack" :src="fileUrl(it.image)" alt="" loading="lazy" draggable="false"><b>{{ it.name }}</b><span class="msub">{{ it.kind }}</span></button>
          <span class="lim-count">{{ it.price }}¢{{ it.count > 1 ? ` ×${it.count}` : '' }}</span>
          <span v-if="basket[it.key]" class="quest-basket">{{ basket[it.key] }} in basket</span>
          <span v-if="it.new" class="quest-new">New</span>
          <span v-if="it.decks" class="quest-decks">In {{ it.decks }} {{ it.decks === 1 ? 'deck' : 'decks' }}</span>
        </div>
      </div>
      <div v-if="!shown.length" class="mempty">Nothing here.</div>
    </template>
  </section>
  <footer v-if="inBasket" class="mfoot quest-basketbar">
    <span class="grow">{{ inBasket }} {{ inBasket === 1 ? 'item' : 'items' }} · {{ total }} credits</span>
    <button @click="clear">Empty the basket</button>
    <button class="primary" :disabled="side === 'buy' && total > shop.credits" @click="go">{{ side === 'buy' ? 'Buy' : 'Sell' }}</button>
  </footer>
</template>
