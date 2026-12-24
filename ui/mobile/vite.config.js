import { defineConfig } from 'vite';
import { uiConfig } from '../viteConfig.js';

export default defineConfig(uiConfig('/mobile/', { port: 5181 }));
