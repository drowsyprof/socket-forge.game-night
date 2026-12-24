#!/usr/bin/env node
// Checks the decks in ../decks against our standards for precons (../decks/README.md), and exits 1 when one
// breaks a rule. Socket Forge's DeckLines reads the cards with Forge's card data, so it has to be built.
// Prices come from Scryfall (cardPrices.mjs).
//
//   node scripts/check-precons.mjs [folder of decks]
//
// SOCKET_FORGE is the folder of Socket Forge's repository. Without it, it is the one in this repository.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { withNamed } from '../src/judge.mjs';
import * as precons from '../src/precons.mjs';
import { cardPrices, priceLines } from './cardPrices.mjs';

const here = path => fileURLToPath(new URL(path, import.meta.url));
const server = process.env.SOCKET_FORGE ?? here('../../../socket-forge');
const folder = process.argv[2] ?? here('../decks');
const { command } = await import(pathToFileURL(join(server, 'scripts/commands.mjs')));
// mvn is a .cmd script on Windows, which Node runs only through the shell.
const mvn = command('mvn', ['-q', 'compile', 'exec:java', '-Dexec.mainClass=socketforge.decks.DeckLines', `-Dexec.args=${folder.replaceAll('\\', '/')}`]);
const run = spawnSync(mvn.file, mvn.args, { shell: mvn.shell, cwd: server, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'inherit'] });
const line = (run.stdout ?? '').split('\n').reverse().find(l => l.startsWith('['));
if (run.status !== 0 || !line) {
  console.error(`Socket Forge couldn't read the decks (exit ${run.status}).`);
  process.exit(2);
}
// Our set data for the checks: Commander products and their sets, and crossover sets (precon-sets.json).
const sets = JSON.parse(readFileSync(new URL('./precon-sets.json', import.meta.url), 'utf8'));
const priced = cardPrices(join(tmpdir(), 'game-night-card-prices.json'));
const all = [];
for (const f of JSON.parse(line)) all.push(f.unreadable ? f : await priceLines({ ...f, deck: withNamed(f.deck) }, priced));
let broken = 0, advised = 0;
for (const f of all) {
  if (f.unreadable) { console.log(`✗ ${f.path}: Forge couldn't read it.`); broken++; continue; }
  // The card lines that name no printing, read from the file: our own cards (no printings) aside.
  const printed = name => (f.deck?.facts?.[name]?.printings?.length ?? 0) > 0;
  const unnamed = precons.unnamedPrintings(readFileSync(join(folder, f.path), 'utf8'), printed);
  const findings = precons.check({ ...f, unnamed }, { sets });
  const worth = f.pricesProblem == null ? `  (${precons.dollars(precons.value(f))})` : '';
  if (!findings.length) { console.log(`✓ ${f.path}${worth}`); continue; }
  const breaks = precons.breaks(findings);
  if (breaks) broken++; else advised++;
  console.log(`${breaks ? '✗' : '•'} ${f.path}${worth}`);
  for (const x of findings) console.log(`    ${x.advice ? 'advice' : 'rule'} [${x.rule}]: ${x.text}`);
}
console.log(`${all.length} precons: ${broken} break a rule, ${advised} have advice.`);
process.exit(broken > 0 ? 1 : 0);
