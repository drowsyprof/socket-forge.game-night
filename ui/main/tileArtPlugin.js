// The tile art editor's save (tile-art.html): GET /__tile-art reads src/menus/tile-art.json, and POST
// writes it and answers { tileArt }.
// Only the Vite dev server has it; the built client and the desktop app don't.
// A save doesn't reload pages that use the menu (a game in progress, say): they pick it up on their next load.
// POST /__tile-art/forge takes a list of 'Name|SET' arts and answers { forge: { art: 'printing' | 'other' | 'none' } },
// what Forge shows for each (forgePrintings.js).
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { cleanTileArt } from '../shared/src/menus/tileArt.js';
import { forgePrinting } from '../shared/src/tileArtEditor/forgePrintings.js';
import { loadForgeIndex } from './forgeIndex.js';

const FILE = fileURLToPath(new URL('../shared/src/menus/tile-art.json', import.meta.url));
const LIMIT = 1 << 20;

export default function tileArtPlugin() {
  return {
    name: 'game-night-tile-art',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__tile-art', async (req, res) => {
        const reply = (status, body) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)); };
        try {
          if (req.url.startsWith('/forge')) {
            if (req.method !== 'POST') return reply(405, { error: 'POST' });
            let body = '';
            for await (const chunk of req) { body += chunk; if (body.length > LIMIT) return reply(413, { error: 'too large' }); }
            const arts = JSON.parse(body);
            if (!Array.isArray(arts)) return reply(400, { error: 'a list of arts' });
            let index;
            try { index = await loadForgeIndex(); }
            catch (e) { return reply(503, { error: e.message }); }
            return reply(200, { forge: Object.fromEntries(arts.filter(a => typeof a === 'string').map(a => [a, forgePrinting(index, a)])) });
          }
          if (req.method === 'GET') return reply(200, JSON.parse(await readFile(FILE, 'utf8')));
          if (req.method !== 'POST') return reply(405, { error: 'GET or POST' });
          let body = '';
          for await (const chunk of req) { body += chunk; if (body.length > LIMIT) return reply(413, { error: 'too large' }); }
          const clean = cleanTileArt(JSON.parse(body));
          await writeFile(FILE, JSON.stringify(clean, null, 2) + '\n');
          reply(200, { tileArt: clean });
        } catch (e) {
          reply(400, { error: e.message });
        }
      });
    },
    // Writing the file shouldn't reload every page that imports the menu.
    handleHotUpdate({ file }) {
      if (file === FILE) return [];
    },
  };
}
