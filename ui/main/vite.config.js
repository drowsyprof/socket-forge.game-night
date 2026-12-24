import { defineConfig } from 'vite';
import { uiConfig } from '../viteConfig.js';
import tileArt from './tileArtPlugin.js';

// tileArt: saves for the tile art editor (tile-art.html), on the dev server only.
export default defineConfig(uiConfig('/', { port: 5180, plugins: [tileArt()] }));
