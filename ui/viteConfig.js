// The Vite configuration that the UIs share. Each is served from a path of its own (uiMode.js), and
// all are built into the repository's `dist/`, the one folder that Socket Forge serves.
import { fileURLToPath } from 'node:url';
import vue from '@vitejs/plugin-vue';

/** Socket Forge's address. It has the game, the pictures and the music; while developing, Vite passes their addresses on to it. */
const server = process.env.SOCKET_FORGE || 'http://127.0.0.1:7171';
const PASSED_ON = ['/img', '/cards.json', '/adventure', '/backdrop', '/music', '/portrait', '/campaign', '/games', '/seats'];

const at = path => fileURLToPath(new URL(path, import.meta.url));

/** @param path where the UI is served: `/` or, for example, `/mobile/` */
export const uiConfig = (path, { port, plugins = [], input } = {}) => ({ command }) => ({
  base: command === 'build' ? path : '/',
  // The menu's own pictures and the icon. The main UI's build has them for all.
  publicDir: command === 'build' && path !== '/' ? false : at('shared/public'),
  plugins: [vue(), ...plugins],
  build: { outDir: at(`../dist${path}`), emptyOutDir: true, ...(input ? { rollupOptions: { input } } : {}) },
  server: { port, proxy: { '/ws': { target: server.replace(/^http/, 'ws'), ws: true }, ...Object.fromEntries(PASSED_ON.map(p => [p, server])) } },
});
