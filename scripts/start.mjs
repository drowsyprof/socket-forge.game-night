// Runs Game Night from this repository: Socket Forge with our extensions, serving our UIs.
//
//   npm start                    builds the UIs, then starts Socket Forge
//   npm run dev [-- mobile]      starts Socket Forge, and a UI's development server with live reload
//
// Socket Forge prints the address that opens it as its admin. In development, use the address this
// prints instead: the same key, on the development server. Stop with Ctrl-C.
import { spawn } from 'node:child_process';
import { delimiter, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { execSync, spawnCommand, stopTree } from '../socket-forge/scripts/commands.mjs';
import { isListeningLine } from '../socket-forge/scripts/launch.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const [dev, ui = 'main'] = process.argv.slice(2);
const PORTS = { main: 5180, mobile: 5181, controller: 5182 };
if (dev && dev !== '--dev' || !PORTS[ui]) { console.error(`Usage: node scripts/start.mjs [--dev [${Object.keys(PORTS).join(' | ')}]]`); process.exit(1); }

if (!dev) execSync('npm', ['run', 'build'], { cwd: root, stdio: 'inherit' });

const extensions = [join(root, 'extensions'), process.env.SOCKET_FORGE_EXTENSIONS].filter(Boolean).join(delimiter);
const server = spawn(process.execPath, [join(root, 'socket-forge/scripts/start.mjs')], {
  env: {
    ...process.env, SOCKET_FORGE_EXTENSIONS: extensions, SOCKET_FORGE_FRONTEND: join(root, 'dist'),
    SOCKET_FORGE_ADVENTURE_COMMAND: JSON.stringify([process.execPath, join(root, 'socket-forge/scripts/adventure.mjs')]),
    SOCKET_FORGE_ADVENTURE_PORT: process.env.SOCKET_FORGE_ADVENTURE_PORT ?? '7181',
  },
  stdio: ['ignore', 'pipe', 'inherit'],
});
const children = [server];
const stop = () => children.forEach(child => stopTree(child));
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
server.once('exit', code => { process.exitCode = code ?? 0; children.slice(1).forEach(child => stopTree(child)); });

createInterface({ input: server.stdout }).on('line', line => {
  console.log(line);
  if (!dev || !isListeningLine(line)) return;
  const address = new URL(line.slice('Open '.length).trim());
  children.push(spawnCommand('npm', ['run', 'dev', '--workspace', `@game-night/${ui}`], { cwd: root, env: { ...process.env, SOCKET_FORGE: address.origin }, stdio: 'inherit' }));
  console.log(`\nOpen http://localhost:${PORTS[ui]}/${address.hash} for the ${ui} UI with live reload.\n`);
});
