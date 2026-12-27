import { createApp, watch } from 'vue';
import '../../shared/src/style.css';
import '../../shared/src/menus/menus.css';
import '../../shared/src/features.js';
import { startApp } from '../../shared/src/app/start.js';
import { deviceUi, uiHref } from '../../shared/src/app/uiMode.js';
import { startOffer } from '../../shared/src/pads/offer.js';
import App from './App.vue';

// People are given this UI's address. A phone, or a player who chose another UI on this device, goes on
// to that one. In development, each UI has a server of its own instead.
const ui = import.meta.env.DEV ? 'main' : deviceUi();
if (ui !== 'main') location.replace(uiHref(location.href, ui));
else {
  startApp(watch);
  createApp(App).mount('#app');
  startOffer();
}
