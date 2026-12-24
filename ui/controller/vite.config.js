import { defineConfig } from 'vite';
import { uiConfig } from '../viteConfig.js';

export default defineConfig(uiConfig('/controller/', { port: 5182 }));
