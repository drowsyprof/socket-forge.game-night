// Every feature's part of the connection: each file says what to do with the messages it cares about
// (connection.js `on`), which happens once it is loaded. An app loads them all by importing this file.
import './app/actions.js';
import './adventure/actions.js';
import './chat/actions.js';
import './conquest/actions.js';
import './decks/decks.js';
import './drafts/actions.js';
import './drafts/draftEnd.js';
import './game/match.js';
import './game/scene.js';
import './gauntlet/actions.js';
import './lobby/lobbies.js';
import './puzzles/actions.js';
import './quest/actions.js';
import './saved/actions.js';
