import { createApp, watch } from 'vue';
import '../../shared/src/style.css';
import '../../shared/src/menus/menus.css';
import './controller.css';
import '../../shared/src/features.js';
import { startApp } from '../../shared/src/app/start.js';
import { startController } from './controller.js';
import ControllerApp from './ControllerApp.vue';

// controller.css goes by this class, so its rules win over the shared ones.
document.documentElement.classList.add('ui-controller');
startApp(watch);
createApp(ControllerApp).mount('#app');
startController();
