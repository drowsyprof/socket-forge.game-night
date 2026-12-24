// Which printings Forge has, for the tile art editor's dev server (tileArtPlugin.js): read from the card
// files of Socket Forge's Forge checkout (socket-forge/vendor/forge), or of FORGE_RES.
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { editionPrintings, scriptName, printingIndex } from '../shared/src/tileArtEditor/forgePrintings.js';

const FORGE_RES = process.env.FORGE_RES ?? fileURLToPath(new URL('../../socket-forge/vendor/forge/forge-gui/res', import.meta.url));

// Built once per process: Forge's res/ folder changes only with a rebuild of that checkout.
let forgeIndex = null;
export function loadForgeIndex() {
  forgeIndex ??= (async () => {
    const editionsDir = join(FORGE_RES, 'editions');
    const editions = await Promise.all((await readdir(editionsDir)).filter(f => f.endsWith('.txt'))
      .map(async f => editionPrintings(await readFile(join(editionsDir, f), 'utf8'))));
    const cardsDir = join(FORGE_RES, 'cardsfolder');
    const scripts = (await readdir(cardsDir, { recursive: true })).filter(f => f.endsWith('.txt'));
    const names = [];
    for (let i = 0; i < scripts.length; i += 500) {
      names.push(...await Promise.all(scripts.slice(i, i + 500).map(async f => scriptName(await readFile(join(cardsDir, f), 'utf8')))));
    }
    return printingIndex(editions, names.filter(Boolean));
  })().catch(e => { forgeIndex = null; throw new Error(`Forge's card files aren't at ${FORGE_RES}: run npm run forge:build (${e.message})`); });
  return forgeIndex;
}
