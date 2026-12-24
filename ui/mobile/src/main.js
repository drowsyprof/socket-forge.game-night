import { createApp, watch } from 'vue';
import '../../shared/src/style.css';
import '../../shared/src/menus/menus.css';
import './mobile.css';
import './menus.css';
import '../../shared/src/features.js';
import { startApp } from '../../shared/src/app/start.js';
import MobileApp from './MobileApp.vue';

// mobile.css and menus.css go by this class, so their rules win over the shared ones.
document.documentElement.classList.add('ui-mobile');
startApp(watch);
createApp(MobileApp).mount('#app');
