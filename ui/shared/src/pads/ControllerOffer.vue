<script setup>
// Offers the controller UI to someone who pressed a button on a controller in the main one (offer.js).
import { offered, stay } from './offer.js';
import { switchUi } from '../app/uiMode.js';
</script>

<template>
  <div v-if="offered" class="veil padoffer" @click.self="stay" @keydown.esc.stop="stay">
    <div class="modal" role="alertdialog" aria-label="Switch to Controller View?">
      <h2>Switch to Controller View?</h2>
      <p>You pressed a button on a controller. This view is for a mouse and keyboard. To come back to it, choose Mouse View in Options.</p>
      <div class="foot">
        <button @click="stay"><b class="b">B</b> Stay here</button>
        <button class="primary" autofocus @click="switchUi('controller')"><b class="a">A</b> Switch</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.padoffer { position: fixed; z-index: 210; }
.modal { max-width: 480px; }
.foot b { display: inline-grid; place-items: center; width: 22px; height: 22px; margin-right: 4px; border-radius: 11px; color: #fff; font-size: 12px; }
.a { background: #107c10; }
.b { background: #c0272c; }
</style>
