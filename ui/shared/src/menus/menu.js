// The menus outside a game: one tree of destinations that every menu skin draws. A skin decides
// how an entry looks, never where it leads; an entry's `go` is the only thing that opens anything.
// go: { menu } opens a branch of the tree, { screen } a screen, { game } a lobby for that game
// (lobby/games.js setupOf), and the others a feature's own start (navigation.js). null means the
// entry can't open yet, and `lock` says why. An entry's `players` and `about` (DETAILS, below) say
// who it is for and how it plays; the tile's panel shows them. docs/menus.md says where a game goes.

import { applyTileArt } from './tileArt.js';
import TILE_ART from './tile-art.json' with { type: 'json' };

/** Menu skins the player can switch between. The first is the default. */
export const SKINS = [
  { id: 'fan', name: 'Card fan' },
  { id: 'minimal', name: 'Minimal' },
];

export function skinOf(id) {
  return SKINS.some(s => s.id === id) ? id : SKINS[0].id;
}

/** A menu entry's art card: `art` is 'Name' or 'Name|SET', the printing whose art to show. */
export function artCard(entry) {
  if (!entry?.art) return null;
  const [name, set] = entry.art.split('|');
  return set ? { name, set } : { name };
}

/**
 * The main menu, in the card fan's order; it opens on the first entry. `art` names a card whose art
 * crop the card fan shows (see artCard); tile-art.json can replace it and set `artAt` (tileArt.js).
 */
const TOURNAMENT = { kind: 'tournament', mode: 'constructed', seats: 4 };
const MAIN_ENTRIES = [
  { id: 'campaign', label: 'Campaign', sub: "Forge's Adventure, and its other long-form modes", art: "Adventurers' Guildhouse|DOM", go: { menu: 'campaign' } },
  { id: 'play', label: 'Play', sub: 'Constructed, Limited, Commander, variants and challenges, against Forge AI or with friends', art: 'Shivan Dragon|M20', go: { menu: 'play' } },
  { id: 'join', label: 'Join a game', sub: "Someone's open lobby, or a code they gave you", art: 'Diplomatic Immunity|SHM', go: { screen: 'join' } },
  { id: 'tournament', label: 'Tournaments', sub: 'Single elimination, Swiss or round robin, with people and Forge AI', art: 'Arena|TMP', go: { game: TOURNAMENT } },
  { id: 'puzzles', label: 'Puzzles', sub: "Forge's puzzles · a board set up, a goal such as win this turn", art: 'Riddlesmith|SOM', go: { puzzles: true } },
  { id: 'decks', label: 'Manage Decks', sub: 'Make your own decks, or copy one to edit', art: 'Demonic Tutor|UMA', go: { screen: 'decks' } },
  { id: 'records', label: 'Game Records', sub: 'Review finished games', art: 'Archivist|USG', go: { games: true } },
  { id: 'options', label: 'Options', sub: "Your profile, sound and controls, and Forge's settings", art: 'Clockwork Hydra|5DN', go: { menu: 'options' } },
];
/** The main menu with tile art overrides (tileArt: tile-art.json's contents; {} for menu.js's own art). */
export const mainMenu = (tileArt = TILE_ART) => applyTileArt('main', MAIN_ENTRIES, tileArt);

const LATER = 'Coming later';

/** A placeholder tile: something we mean to add, shown with what it waits on. */
const later = (id, label, sub, { tag = 'Forge', art = null, lock = LATER } = {}) => ({ id, label, tag, art, sub, go: null, lock, soon: true });
/** A tile that opens a branch of the tree. */
const branch = (id, label, sub, art, menu, tag) => ({ id, label, tag, art, sub, go: { menu } });

/**
 * A tile for a format with deck rules, by its code in a deck's `formats`: it opens a lobby for it, and
 * is locked until the player has a deck for it. `decks` is null while the decks aren't known.
 */
function formatTile(decks, { id, label, sub, art, tag = 'Forge' }, game = {}) {
  const has = !decks || decks.some(d => (d.formats ?? d.legal ?? []).includes(id));
  const article = /^[aeiou]/i.test(label) ? 'an' : 'a';
  return { id, label, tag, art, sub, ...(has ? { go: { game: { mode: id, ...game } } } : { go: null, lock: `Make ${article} ${label} deck in Manage Decks`, needsDeck: `You must create ${article} ${label} deck first!` }) };
}

/** A tile that opens a lobby with Forge's variants ticked (variants.js). */
const variantTile = (id, label, sub, art, game, tag = 'Forge') => ({ id, label, tag, art, sub, go: { game } });

// Horde starts as Commander, and its lobby switches to Constructed decks. The lobby's options choose
// the rules, the Horde deck and the ban list. The Horde has no seat: the mode's extension adds it.
const horde = { mode: 'horde-commander', seats: 2 };
const constructed = { mode: 'constructed' };
const commander = { mode: 'commander' };
/** BANG! Magic: a Commander free-for-all of five or six, with roles dealt in secret. Forge's AI can't play it. */
const bang = { mode: 'bang', seats: 5 };
/** Kitchen Table: any deck, and nobody checks it. The lobby switches between the two kinds. */
const kitchen = { mode: 'constructed', allowIllegal: true };
/** Two teams of two. `table` is '2hg' for Two-Headed Giant, or '2v2'. */
const teamGame = (base, table) => ({ ...base, teams: true, table });
/** The games that an extension adds, by the tile that opens them. The server may not have it. */
const EXTENSION_MODES = { creaturefeature: 'creaturefeature', paupercommander: 'paupercommander', pendragon: 'pendragon', horde: 'horde-commander', bang: 'bang', garruk: 'garruk', packwars: 'pack-wars', blitz: 'booster-blitz' };

/**
 * The menus below the main menu, by path ('play', 'play/commander'...): each a title, a line under
 * it and its entries. An entry's `go` opens a destination, or `{ menu }` a branch.
 *
 * Where a game goes (docs/menus.md): a deck built at the table is Limited; a format that only adds
 * deck rules goes under its family, Constructed or Commander; anything that changes the rules or
 * the table is a Variant, and a variant that only accepts Commander decks keeps its Commander
 * version inside its own tile; play against a deck that plays itself is a Challenge. Who made a
 * format is its tag, never its place.
 *
 * and which can switch the Forge it runs on. startsAdventure: the server can start Adventure (welcome.startsAdventure).
 * decks: the listed decks, which unlock the format tiles (formatTile), or null while they aren't known. modes: the server's added modes
 * (welcome.modes); a tile for one it doesn't have is locked.
 * updates: the desktop app can check for a new version (window.gameNight.checkForUpdates).
 * ui: the UI this page is (uiMode.js), which Options offers to change.
 * tileArt: the tile art overrides (tile-art.json, tileArt.js); {} gives menu.js's own art.
 */
export function menuTree({ desktop = false, startsAdventure = false, decks = [], updates = false, modes = null, ui = 'main', tileArt = TILE_ART } = {}) {
  const adventure = { id: 'adventure', label: 'Adventure', tag: 'Forge', art: "Adventurers' Guildhouse|DOM", sub: "Forge's Adventure mode · explore the world, duels open here",
    ...(startsAdventure ? { go: { adventure: true } } : { go: null, lock: "This server can't start it" }) };
  const tree = {
    options: { title: 'Options', sub: 'Settings for this app.', entries: [
      { id: 'profile', label: 'Profile', tag: 'You', art: 'Mirror of the Forebears|SHM', sub: 'Your name and portrait at every table', go: { screen: 'profile' } },
      { id: 'accessibility', label: 'Accessibility', tag: 'You', art: 'Magnifying Glass|ATQ', sub: 'Turn and priority markers', go: { screen: 'accessibility' } },
      { id: 'updates', label: 'Check for Updates', tag: 'Desktop app', art: 'Clockwork Hydra|5DN', sub: 'Look for a new version of Game Night now',
        ...(updates ? { go: { updates: true } } : { go: null, lock: 'Only in the desktop app' }) },
      ui === 'controller'
        ? { id: 'mouse', label: 'Mouse View', tag: 'You', art: "Wizard's Rockets|TMP", sub: 'Leave the controller view for the one made for a mouse and keyboard', go: { ui: 'main' } }
        : { id: 'controller', label: 'Controller View', tag: 'You', art: 'Pilgrim\'s Eye|WWK', sub: 'Game Night for a game controller, on a television or a handheld', go: { ui: 'controller' } },
      ...(ui === 'controller' ? [{ id: 'controllers', label: 'Controllers', tag: 'You', art: 'Unwinding Clock|NPH', sub: "Set up a controller whose buttons do the wrong thing", go: { screen: 'controllers' } }] : []),
      { id: 'images', label: 'Card Images', tag: 'Forge', art: 'Scrying Sheets|CSP', sub: "Forge's Download Card Images · get every picture ahead of time, or a format's or some sets'",
        go: { cardImages: true } },
      { id: 'engine', label: 'Forge Engine', tag: 'Forge', art: 'Great Furnace|MRD', sub: "Which fork of Forge's rules engine the app runs on: the default, Forge's main repository or any fork",
        ...(desktop ? { go: { screen: 'forgeEngine' } } : { go: null, lock: 'Only in the desktop app' }) },
      { id: 'sound', label: 'Sound', tag: 'You', art: 'Harmonize|PLC', sub: "Sound effects and music, here and on Adventure's screen", go: { screen: 'sound' } },
      { id: 'prompts', label: 'Prompts', tag: 'You', art: 'Alarum|MIR', sub: 'What stops a yield, the warning before mana empties, and ordering cards going to the graveyard', go: { screen: 'prompts' } },
      { id: 'rules', label: 'Game Rules', tag: 'Forge', art: "Judge's Familiar|GTC", sub: "Forge's rules for games with no lobby, and the lobby's defaults: mulligan, undo, the AI; ante, card art",
        go: { screen: 'gameRules' } },
      { id: 'llm', label: 'Experimental LLM Content', tag: 'You', art: 'Thought Monitor|MH2', sub: 'LLM players and AI annotations: hidden unless you turn them on', go: { screen: 'llmContent' } },
      later('motion', 'Motion', 'Animations and reduced motion', { tag: 'Options', art: 'Time Warp|TMP' }),
    ] },
    campaign: { title: 'Campaign', sub: 'Long-form play against Forge AI.', entries: [
      adventure,
      { id: 'quest', label: 'Quest', tag: 'Forge', art: 'Explorer\'s Scope|ZEN', sub: "Forge's Quest mode · win duels, earn cards, build your collection", go: { quest: true } },
      { id: 'conquest', label: 'Planar Conquest', tag: 'Forge', art: 'Planar Bridge|AER', sub: "Forge's Planar Conquest · travel the planes, conquer them", go: { conquest: true } },
      { id: 'gauntlet', label: 'Gauntlet', tag: 'Forge', art: 'Gauntlet of Power|TSB', sub: "Forge's Gauntlet · one deck against a run of opponents, a match each round", go: { gauntlet: 'gauntlet' } },
      { id: 'commandergauntlet', label: 'Commander Gauntlet', tag: 'Forge', art: 'Command Tower|C13', sub: "Forge's Commander Gauntlet · a Commander deck against a run of opponents", go: { gauntlet: 'commander' } },
    ] },

    play: { title: 'Play', sub: 'Every game we can play, against Forge AI or with others.', entries: [
      branch('constructed', 'Constructed', 'Open, Standard, Modern, Pauper, Creature Feature and more', 'Lightning Bolt|M11', 'play/constructed', 'Your own deck'),
      branch('limited', 'Limited', 'Jumpstart, Sealed, drafts and our boxed sets', 'Booster Tutor|UNH', 'play/limited', 'Built at the table'),
      branch('commander', 'Commander', 'Duel Commander, Brawl, Oathbreaker, Tiny Leaders and more', 'Command Tower|C13', 'play/commander', 'Commander'),
      branch('variants', 'Variants', 'Planechase, Archenemy, Two-Headed Giant, party games and more', 'Planar Bridge|AER', 'play/variants', 'New rules'),
      branch('challenges', 'Challenges', 'Horde and challenge decks: a deck that plays itself against you or your team', 'Hydra Broodmaster|JOU', 'play/challenges', 'Co-op'),
      // Kitchen Table: no rules at all. Any deck of either kind, unchecked; a deck with a commander plays as Commander.
      { id: 'kitchentable', label: 'Kitchen Table', tag: 'No rules', art: 'Kitchen Finks|SHM', sub: 'Play whatever you want: no deck rules at all', go: { game: kitchen } },
    ] },

    'play/constructed': { title: 'Constructed', sub: 'Bring a deck you built ahead of time, and play Magic.', entries: [
      // Open: Constructed's own deck rules and nothing more. It takes every deck that meets them, marked for any format or none (lobby.js takesAnyLegal).
      { id: 'open', label: 'Open', tag: 'Any 60-card deck', art: 'Llanowar Elves|M19', sub: 'Any deck of 60 cards or more, up to four of a card, with no ban list',
        go: { game: constructed } },
      formatTile(decks, { id: 'standard', label: 'Standard', sub: 'Cards from the newest sets, with its ban list', art: 'Thoughtseize|THS' }),
      formatTile(decks, { id: 'pioneer', label: 'Pioneer', sub: 'Return to Ravnica onward, with its ban list', art: 'Teferi, Hero of Dominaria|DOM' }),
      formatTile(decks, { id: 'historic', label: 'Historic', sub: "Arena's Historic: cards on Arena, with its ban list", art: 'History of Benalia|DOM' }),
      formatTile(decks, { id: 'modern', label: 'Modern', sub: 'Eighth Edition onward, with its ban list', art: 'Tarmogoyf|FUT' }),
      formatTile(decks, { id: 'premodern', label: 'Premodern', sub: 'Fourth Edition through Scourge, with its ban list', art: 'Psychatog|ODY' }),
      formatTile(decks, { id: 'legacy', label: 'Legacy', sub: 'Every card, with its ban list', art: 'Brainstorm|ICE' }),
      formatTile(decks, { id: 'vintage', label: 'Vintage', sub: 'Every card, with its restricted list', art: 'Ancestral Recall|LEA' }),
      formatTile(decks, { id: 'pauper', label: 'Pauper', sub: 'Commons only', art: 'Lightning Bolt|M10' }),
      formatTile(decks, { id: 'creaturefeature', label: 'Creature Feature', tag: 'Our format', art: 'Craterhoof Behemoth|AVR', sub: 'At least half creatures, most of them sharing a type' }),
    ] },

    'play/limited': { title: 'Limited', sub: 'Build a deck at the table from what you are dealt.', entries: [
      { id: 'jumpstart', label: 'Jumpstart', tag: 'Forge', art: 'Lightning Bolt|M11', sub: "Forge's Jumpstart products · choose two themed packets", go: { sealed: true } },
      { id: 'sealed', label: 'Sealed', tag: 'Forge', art: 'Booster Tutor|UNH', sub: 'Build a deck from a sealed pool of boosters', go: { limited: 'sealed' } },
      { id: 'draft', label: 'Booster Draft', tag: 'Forge', art: 'Cogwork Librarian|CNS', sub: 'Draft boosters with people on other devices and Forge AI drafters, up to eight', go: { game: { kind: 'draft', draft: { pool: 'Block' }, seats: 8 } } },
      { id: 'cube', label: 'Cube Draft', tag: 'Cube', art: 'Deranged Hermit|ULG', sub: "Draft one of Forge's cubes, or import one from CubeCobra", go: { game: { kind: 'draft', draft: { pool: 'Custom' }, seats: 8 } } },
      { id: 'commanderdraft', label: 'Commander Draft', tag: 'Forge', art: 'Command Tower|CMR', sub: 'Draft a Commander set (Commander Legends, Baldur\'s Gate): choose its block', go: { game: { kind: 'draft', draft: { pool: 'Block', product: 'Commander Legends' }, seats: 8 } } },
      { id: 'winston', label: 'Winston Draft', tag: 'Forge', art: 'Booster Tutor|UNH', sub: 'Two players draft from piles: take one or pass it', go: { limited: 'winston' } },
      branch('minigames', 'Minigames', 'Quick games with a booster each: Pack Wars and Booster Blitz', 'Pack Rat|RTR', 'play/limited/minigames', 'Packs'),
      { id: 'events', label: 'Saved Events', tag: 'Forge', art: 'Archivist|USG', sub: 'Your Sealed pools and drafts: build their decks and play them', go: { limited: null } },
    ] },
    'play/limited/minigames': { title: 'Minigames', sub: 'Quick games played with the cards of a booster or two, against Forge AI.', entries: [
      { id: 'packwars', label: 'Pack Wars', tag: 'Minigame', art: 'Pack Rat|RTR', sub: 'An unopened pack and 15 basic lands is your deck: best of three', go: { game: { mode: 'pack-wars' } } },
      { id: 'blitz', label: 'Booster Blitz', tag: 'Minigame', art: 'Blitz Hellion|ARB', sub: 'Three-card piles from a pack, 5 life, unlimited mana: best of three', go: { game: { mode: 'booster-blitz' } } },
    ] },
    'play/commander': { title: 'Commander', sub: 'Commander and the formats that change its deck rules.', entries: [
      { id: 'commander', label: 'Commander', tag: 'Forge', art: 'Command Tower|C13', sub: "Forge's Commander precons or yours · free-for-all against up to five AI", go: { game: commander } },
      formatTile(decks, { id: 'duelcommander', label: 'Duel Commander', art: 'Derevi, Empyrial Tactician|C13', sub: 'One-on-one Commander at 20 life, with its own ban list' }),
      formatTile(decks, { id: 'brawl', label: 'Brawl', art: 'Golos, Tireless Pilgrim|M20', sub: "Arena's 100-card Brawl, with Arena's card pool" }),
      formatTile(decks, { id: 'oathbreaker', label: 'Oathbreaker', art: 'Saheeli, Sublime Artificer|WAR', sub: 'A planeswalker leads, with a signature spell' }),
      formatTile(decks, { id: 'tinyleaders', label: 'Tiny Leaders', art: 'Isamaru, Hound of Konda|CHK', sub: '50-card Commander, every card mana value 3 or less' }),
      formatTile(decks, { id: 'predh', label: 'PreDH', art: 'Rafiq of the Many|ALA', sub: 'Commander with cards printed before the first Commander decks' }),
      formatTile(decks, { id: 'paupercommander', label: 'Pauper Commander', tag: 'Commons', art: 'Guardian of the Guildpact|CON', sub: 'Commons only, led by an uncommon creature' }),
      formatTile(decks, { id: 'pendragon', label: 'Pendragon', tag: 'Commons', art: 'Kaldra Compleat|MH2', sub: 'A common creature and its Excalibur lead 98 commons' }),
    ] },

    'play/variants': { title: 'Variants', sub: 'Games that change the rules or the table.', entries: [
      branch('planechase', 'Planechase', 'A shared plane changes the rules; roll the planar die to move on', 'Planar Bridge|AER', 'play/variants/planechase', 'Forge'),
      branch('archenemy', 'Archenemy', 'One villain with a scheme deck against everyone else', 'Nicol Bolas, Planeswalker|CON', 'play/variants/archenemy', 'Forge'),
      variantTile('vanguard', 'Vanguard', 'Each player has an avatar that changes life, hand size and more', 'Akroma, Angel of Wrath|TSP',
        { ...constructed, variants: ['vanguard'] }),
      branch('momir', 'Momir', 'No deck to bring: 60 basic lands, and random creatures from an avatar', 'Momir Vig, Simic Visionary|DIS', 'play/variants/momir', 'Forge'),
      branch('twoheadedgiant', 'Two-Headed Giant', 'Teams of two share a life total and take their turns together', 'Two-Headed Giant|DOM', 'play/variants/twoheadedgiant', 'Teams'),
      branch('teamvsteam', 'Team vs. Team', 'Two teams of two, each player with their own life and turn', 'Allied Strategies|PLS', 'play/variants/teamvsteam', 'Teams'),
      later('emperor', 'Emperor', 'Teams of three: an emperor in the middle, a general each side', { tag: 'Teams', art: 'Imperial Recruiter|P3K', lock: 'Needs range of influence in Forge' }),
      later('grandmelee', 'Grand Melee', 'A big free-for-all where several players take turns at once', { tag: 'Free-for-all', art: 'Grand Melee|VIS', lock: 'Needs simultaneous turns in Forge' }),
      branch('party', 'Party Games', "Hidden roles, secret targets and a shared library: Treachery, Kingdoms, Pile o' Magic…", 'Council of the Absolute|DGM', 'play/variants/party', 'Party'),
    ] },
    'play/variants/planechase': { title: 'Planechase', sub: 'Everyone shares a plane that changes the rules.', entries: [
      variantTile('planechase', 'Planechase', 'With Constructed decks', 'Planar Bridge|AER',
        { ...constructed, variants: ['planechase'] }, 'Constructed'),
      variantTile('planechasecommander', 'Planechase Commander', 'With Commander decks', 'Command Tower|C13',
        { ...commander, variants: ['planechase'] }, 'Commander'),
    ] },
    'play/variants/archenemy': { title: 'Archenemy', sub: 'Scheme decks: one villain against everyone, or every player a villain.', entries: [
      variantTile('archenemy', 'Archenemy', 'One archenemy against everyone else, with Constructed decks', 'Nicol Bolas, Planeswalker|CON',
        { ...constructed, variants: ['archenemy'], opponents: 2 }, 'Constructed'),
      variantTile('archenemycommander', 'Archenemy Commander', 'Archenemy with Commander decks', 'The Ur-Dragon|C17',
        { ...commander, variants: ['archenemy'], opponents: 2 }, 'Commander'),
      variantTile('rumble', 'Archenemy Rumble', 'Every player is an archenemy, with Constructed decks', 'Grand Melee|VIS',
        { ...constructed, variants: ['rumble'], opponents: 2 }, 'Constructed'),
      variantTile('rumblecommander', 'Rumble Commander', 'Archenemy Rumble with Commander decks', 'Scheming Symmetry|BBD',
        { ...commander, variants: ['rumble'], opponents: 2 }, 'Commander'),
    ] },
    'play/variants/momir': { title: 'Momir', sub: 'Every seat is dealt 60 basic lands and an avatar that makes random cards.', entries: [
      variantTile('momir', 'Momir Basic', '60 basic lands; discard one to make a random creature', 'Momir Vig, Simic Visionary|DIS',
        { ...constructed, variants: ['momir'] }),
      variantTile('mojhosto', 'MoJhoSto', 'Momir Basic with Jhoira and Stonehewer Giant', 'Jhoira of the Ghitu|VIS',
        { ...constructed, variants: ['mojhosto'] }),
    ] },
    'play/variants/twoheadedgiant': { title: 'Two-Headed Giant', sub: 'Teams of two share a life total and take their turns together.', entries: [
      variantTile('twoheadedgiant', 'Two-Headed Giant', 'With Constructed decks · 30 life per team', 'Two-Headed Giant|DOM',
        teamGame(constructed, '2hg'), 'Constructed'),
      variantTile('twoheadedgiantcommander', 'Two-Headed Giant Commander', 'With Commander decks · 60 life per team', 'Command Tower|C13',
        teamGame(commander, '2hg'), 'Commander'),
    ] },
    'play/variants/teamvsteam': { title: 'Team vs. Team', sub: 'Two teams of two; teammates win together but keep their own life and turns.', entries: [
      variantTile('teamvsteam', 'Team vs. Team', 'With Constructed decks', 'Allied Strategies|PLS',
        teamGame(constructed, '2v2'), 'Constructed'),
      variantTile('teamvsteamcommander', 'Team vs. Team Commander', 'With Commander decks', 'Command Tower|C13',
        teamGame(commander, '2v2'), 'Commander'),
    ] },
    'play/variants/party': { title: 'Party Games', sub: 'Social multiplayer: hidden roles, secret targets, shared piles. Most want four or more players.', entries: [
      later('kingdoms', 'Kingdoms', 'Hidden roles: King, Knight, Bandits, Assassin, Usurper', { tag: 'Hidden roles', art: 'Throne of the High City|CN2' }),
      later('treachery', 'Treachery', 'Hidden roles: Leader, Guardians, Assassins, Traitor', { tag: 'Hidden roles', art: 'Treachery|USG' }),
      branch('bang', 'BANG! Magic', 'Hidden roles after the card game BANG!: Sheriff, Deputy, Outlaws, Renegade', 'Dead Man\'s Chest|C14', 'play/variants/party/bang', 'Hidden roles'),
      later('hitmen', 'Hitmen', 'Each player secretly hunts a target', { tag: 'Our format', art: 'Hired Poisoner|M20' }),
      later('pileomagic', "Pile o' Magic", 'Everyone draws from one huge shared pile of cards', { tag: 'Our format', art: 'Pile On|OTJ' }),
    ] },
    'play/variants/party/bang': { title: 'BANG! Magic', sub: 'Roles from the card game BANG!, with Commander decks.', entries: [
      { id: 'bang', label: 'BANG! Magic', tag: 'Commander', art: 'Dead Man\'s Chest|C14', sub: 'Sheriff, Deputies, Outlaws and a Renegade, dealt in secret, in a Commander game', go: { game: bang } },
      later('kingdombang', 'Kingdom BANG EDH', 'BANG-style roles with Commander decks', { tag: 'Commander', art: 'Command Tower|C13' }),
    ] },

    'play/challenges': { title: 'Challenges', sub: 'Decks that play themselves against you or your team: no one has to run the other side.', entries: [
      branch('horde', 'Horde', 'Survivors against a deck that plays itself, and its staged and drafted forms', 'Grave Titan|M11', 'play/challenges/horde', 'Horde'),
      later('hydra', 'Face the Hydra', 'Theros challenge deck: cut down the Hydra\'s heads', { tag: 'Challenge deck', art: 'Hydra Broodmaster|JOU' }),
      later('god', 'Defeat a God', 'Journey into Nyx challenge deck: bring down a god', { tag: 'Challenge deck', art: 'Xenagos, God of Revels|BNG' }),
      later('battlethehorde', 'Battle the Horde', 'Born of the Gods challenge deck: hold off the Minotaur horde', { tag: 'Challenge deck', art: 'Felhide Brawler|BNG', lock: 'Needs custom cards' }),
      { id: 'garruk', label: 'Hunted by Garruk', tag: 'Challenge', art: 'Garruk the Slayer|PPC1', sub: 'M15 prerelease challenge: face Garruk the Slayer and his wolves', go: { game: { mode: 'garruk' } } },
    ] },
    'play/challenges/horde': { title: 'Horde', sub: 'Survivors against a deck that plays itself.', entries: [
      { id: 'horde', label: 'Horde', tag: 'Horde', art: 'Grave Titan|M11', sub: 'Survivors against a deck that plays itself', go: { game: horde } },
      later('raid', 'Raid', 'Staged Horde scenarios with bosses and loot', { tag: 'Horde', art: 'Hellkite Tyrant|GTC', lock: 'Needs custom cards' }),
      later('hordecube', 'Horde Cube', 'Draft from a cube alongside the Horde, then face it', { tag: 'Draft', art: 'Rotlung Reanimator|ONS', lock: 'Needs custom cards' }),
    ] },
  };
  for (const [path, node] of Object.entries(tree)) {
    for (const e of node.entries) Object.assign(e, DETAILS[`${path}/${e.id}`]);
    if (modes) node.entries = node.entries.map(e => (e.go?.game && EXTENSION_MODES[e.id] && !modes.some(m => m.id === EXTENSION_MODES[e.id]) ? { ...e, go: null, lock: 'This server doesn\'t have it' } : e));
    node.entries = applyTileArt(path, node.entries, tileArt);
  }
  return tree;
}

const SOLO_VS_AI = 'One player, against Forge AI';
const CONSTRUCTED_TABLE = '2 to 4 players · people or Forge AI';
const COMMANDER_TABLE = '2 to 6 players · people or Forge AI';
const TEAM_TABLE = 'Exactly 4 players, two teams of 2';
const CHALLENGE_TABLE = '1 or more players, as a team';

/**
 * Who each mode is for and how it plays, by '<menu path>/<entry id>'. `players` is what the app
 * seats (the lobby's limits, lobby.js maxOpponents) and, where the format is made for a number,
 * that number.
 */
export const DETAILS = {
  'options/llm': { about: "Large language models are experimental here. On, the desktop app can add an LLM such as Claude, Codex or a local Ollama model to your lobby, and Accessibility has AI annotations, an AI's advice at each of your decisions. Off, the app offers none of it. A lobby always says which players are LLMs." },
  'options/profile': { about: "The name you play under and your portrait, one of Forge's player avatars. Every lobby sits you down with them, on any server." },
  'options/accessibility': { about: "Turn and priority markers put a gold ribbon and ring on the portrait of the player whose turn it is, a gold edge around their board, and a blue chip on whoever the game is waiting on. Each person sets these for themselves." },
  'options/controller': { about: "Every screen, larger, and a match drawn for a screen across the room. An Xbox controller or any like it plays it all, and the bar at the bottom says what each button does. Pressing a button on a controller offers it too. This device opens in it from now on, until you leave it under Options." },
  'options/controllers': { about: "Most controllers work at once. For one that doesn't, press each of its buttons when asked, and this browser remembers where they are." },
  'options/images': { about: "Forge's own Download Card Images. Choose every set, a format or some sets; it counts the printings that have a picture and downloads the rest into Forge's image cache, which every Forge on this computer shares. Without it, each picture is downloaded the first time a card is shown." },
  'options/updates': { about: 'Asks the release page for a newer version. It asks again about a version you turned down before, and asks before downloading and before installing. It never restarts during a game.' },

  'campaign/adventure': { players: SOLO_VS_AI, about: "Forge's open-world mode: walk the map, enter towns and dungeons, and duel what you meet. Wins earn cards, gold and items for your deck. It runs in its own window; each duel opens here." },
  'campaign/quest': { players: SOLO_VS_AI, about: 'Start with a small pool, win duels and challenges to earn credits and cards, and buy boosters in the shop to build up your collection.' },
  'campaign/conquest': { players: SOLO_VS_AI, about: 'Travel a chain of planes with a commander, beating opponents on each to unlock cards and new planeswalkers.' },
  'campaign/gauntlet': { players: SOLO_VS_AI, about: 'Pick one deck and play a run of opponents, one match per round. Lose a match and the run ends. Runs are saved, so you can stop and come back.' },
  'campaign/commandergauntlet': { players: SOLO_VS_AI, about: 'A Gauntlet with a Commander deck: a run of one-on-one Commander matches.' },

  'play/constructed': { players: '2 to 4 players', about: 'Bring a deck you built ahead of time: 60 cards or more, any number of basic lands, up to four of any other card. The formats here add a card pool or a ban list to that, and nothing else changes.' },
  'play/limited': { players: '1 to 8 players, by mode', about: 'Build a 40-card deck from cards dealt at the table: packets, sealed boosters or a draft. Each draft is made for a set number of players; the tiles say which.' },
  'play/commander': { players: '2 to 6 players', about: '100-card singleton decks led by a legendary commander, usually free-for-all at 40 life. The formats here change its deck rules, its life total or its card pool.' },
  'play/variants': { players: '2 or more players, by variant', about: 'Games that change how Magic plays: planes, schemes and avatars, teams that share life and turns, and party games with hidden roles. Most take Constructed or Commander decks; where both work, the tile opens a choice of the two.' },
  'play/kitchentable': { players: '2 to 6 players · people or Forge AI', about: 'No deck rules at all. Any size, any number of copies, any cards, and as many commanders as you like: a deck with a commander plays with Commander\'s command zone and life. Set up the table however you want.' },
  'play/challenges': { players: CHALLENGE_TABLE, about: 'Co-op play against a deck that plays itself: the Horde, and the challenge decks Wizards made. Nobody has to run the other side.' },

  'play/constructed/open': { players: CONSTRUCTED_TABLE, about: "Magic's own deck rules and nothing more: 60 cards or more, and no more than four of any card but basic lands. Every deck that meets them is here, whatever formats it is for: our test decks, Forge precons and your own." },
  'play/constructed/standard': { players: CONSTRUCTED_TABLE, about: 'Cards from the newest sets, with its ban list. Usually played one on one.' },
  'play/constructed/pioneer': { players: CONSTRUCTED_TABLE, about: 'Cards from Return to Ravnica onward, with its ban list. Usually played one on one.' },
  'play/constructed/historic': { players: CONSTRUCTED_TABLE, about: "Arena's Historic: the cards on Magic: The Gathering Arena, with its ban list. Usually played one on one." },
  'play/constructed/modern': { players: CONSTRUCTED_TABLE, about: 'Cards from Eighth Edition onward, with its ban list. Usually played one on one.' },
  'play/constructed/premodern': { players: CONSTRUCTED_TABLE, about: 'Cards from Fourth Edition through Scourge, with its ban list. Usually played one on one.' },
  'play/constructed/legacy': { players: CONSTRUCTED_TABLE, about: 'Nearly every card ever printed, with its ban list. Usually played one on one.' },
  'play/constructed/vintage': { players: CONSTRUCTED_TABLE, about: 'Every card, with the most powerful limited to one copy (the restricted list). Usually played one on one.' },
  'play/constructed/pauper': { players: CONSTRUCTED_TABLE, about: 'Only cards printed at common. Usually played one on one.' },
  'play/constructed/creaturefeature': { players: CONSTRUCTED_TABLE, about: 'Our format: 60-card decks at least half creatures, with two thirds of those sharing a creature type. No cards that punish a creature type. Plays as normal Magic.' },

  'play/limited/jumpstart': { players: '2 to 4 players · you and up to 3 Forge AI', about: 'Choose two themed 20-card packets and shuffle them together into a 40-card deck. No deckbuilding: pick and play.' },
  'play/limited/sealed': { players: SOLO_VS_AI, about: 'Open a pool of boosters (six, for most sets) and build a 40-card deck from it, adding basic lands. Then play the AI\'s Sealed decks.' },
  'play/limited/draft': { players: '2 to 8 drafters · made for 8', about: 'Each drafter opens a booster, takes one card and passes the rest; three boosters each. Booster draft is designed for eight. With fewer, packs come back around more and there are fewer cards to go round, so fill the empty seats with Forge AI drafters. Afterwards, everyone at the table who is a person or an LLM plays one free-for-all game.' },
  'play/limited/cube': { players: '2 to 8 drafters · most cubes made for 8', about: 'A booster draft from a cube, a fixed list of cards chosen to draft well together. Most cubes are built for eight drafters, some for six; fill empty seats with Forge AI drafters.' },
  'play/limited/commanderdraft': { players: '2 to 8 drafters · made for 8, games of 4', about: "Draft a Commander draft set such as Commander Legends or Baldur's Gate, then build a 60-card Commander deck with a commander you drafted. The sets are made for eight drafters playing in groups of four." },
  'play/limited/winston': { players: 'Exactly 2 players · you and Forge AI', about: 'Cards from six boosters form a face-down stack, with three piles beside it. Look at a pile: take it, or add a card from the stack to it and look at the next. Made for two.' },
  'play/limited/minigames': { players: SOLO_VS_AI, about: "Wizards' minigames that are games of Magic, played with booster packs Forge opens for any set: Pack Wars (Mini-Master) and Booster Blitz." },
  'play/limited/minigames/packwars': { players: SOLO_VS_AI, about: "Wizards' Mini-Master, better known as Pack Wars. Each player opens one booster and shuffles it with three of each basic land, without looking: that's the deck. Play a best of three." },
  'play/limited/minigames/blitz': { players: SOLO_VS_AI, about: "Wizards' Booster Blitz. Split your pack into four face-down piles of three cards; each game, each player hands the other one of their opponent's piles. Start at 5 life with unlimited mana and all three cards in hand. Beyond Booster Blitz: two packs each, three piles. Best of three." },
  'play/limited/events': { about: 'The Sealed pools and drafts you have played: build or change their decks, and play them again.' },

  'play/commander/commander': { players: COMMANDER_TABLE, about: "Forge's Commander precons or your own: 100 cards, one of each, led by a legendary creature. 40 life; 21 combat damage from one commander knocks a player out. Best with four." },
  'play/commander/duelcommander': { players: 'Exactly 2 players', about: "Commander for two, with its own ban list: 100 cards, one of each, led by a legendary creature. 20 life and no commander damage. With two commanders, once one is cast from the command zone the other can't be cast from there." },
  'play/commander/brawl': { players: COMMANDER_TABLE, about: "Arena's Brawl: 100 cards from the cards on Arena, led by a legendary creature or planeswalker. 25 life one on one, 30 with more players; the first mulligan is free and there is no commander damage. Paper Brawl's 60-card Standard version isn't in Forge." },
  'play/commander/oathbreaker': { players: COMMANDER_TABLE, about: 'A 60-card deck led by a planeswalker, with a signature spell you can cast from the command zone while it is out. 20 life. Best with four.' },
  'play/commander/tinyleaders': { players: COMMANDER_TABLE, about: '50-card Commander where every card, commander included, has mana value 3 or less. 25 life. Usually played one on one.' },
  'play/commander/predh': { players: COMMANDER_TABLE, about: "Commander with only the cards printed before the first Commander decks, in Forge's PreDH card pool. Otherwise Commander's rules: 40 life and commander damage." },
  'play/commander/paupercommander': { players: COMMANDER_TABLE, about: "Commander on commons: an uncommon creature leads 99 cards printed at common on paper or Magic Online. 30 life. Its 16 commander damage isn't in Forge yet: 21 still applies." },
  'play/commander/pendragon': { players: COMMANDER_TABLE, about: 'Commander on commons, after King Arthur: a common creature and a legendary Equipment, its Excalibur, lead 98 commons. 30 life.' },

  'play/variants/planechase': { players: '2 to 6 players, by deck', about: 'A shared plane changes the rules for everyone. On your turn, roll the planar die to planeswalk to the next plane or trigger chaos. Play it with Constructed or Commander decks.' },
  'play/variants/archenemy': { players: '3 to 5 players', about: 'Scheme decks: one archenemy at 40 life sets a scheme in motion each turn against a team of everyone else, or in Rumble every player is an archenemy. Play it with Constructed or Commander decks.' },
  'play/variants/vanguard': { players: CONSTRUCTED_TABLE, about: 'Each player has an avatar card that changes their starting life and hand size and adds an ability of its own.' },
  'play/variants/momir': { players: CONSTRUCTED_TABLE, about: 'No deck to bring: every seat is dealt 60 basic lands and an avatar that turns them into random cards.' },
  'play/variants/twoheadedgiant': { players: TEAM_TABLE, about: 'Each team shares one life total and takes its turns together: both teammates attack at once and block for each other. Play it with Constructed or Commander decks.' },
  'play/variants/teamvsteam': { players: TEAM_TABLE, about: "Two teams of two. Each player keeps their own life total and turn; teammates aren't opponents, so \"each opponent\" skips your teammate, and a team wins together. Play it with Constructed or Commander decks." },
  'play/variants/emperor': { players: '6 players, two teams of 3', about: "Each team has an emperor in the middle and a general on each side. A player can affect only those within range of influence, and a team wins when the other team's emperor loses." },
  'play/variants/grandmelee': { players: '10 or more players', about: 'A free-for-all too big for one turn at a time: several players take their turns at once, each affecting only the players near them.' },
  'play/variants/party': { players: '3 to 8 players, by game', about: 'Multiplayer games built for a crowd: hidden roles, secret targets and a shared library. Most need four or more players.' },

  'play/variants/planechase/planechase': { players: CONSTRUCTED_TABLE, about: 'A shared plane changes the rules for everyone. On your turn, roll the planar die to planeswalk to the next plane or trigger chaos.' },
  'play/variants/planechase/planechasecommander': { players: COMMANDER_TABLE, about: 'Commander with a shared plane that changes the rules. Roll the planar die to planeswalk or trigger chaos.' },
  'play/variants/archenemy/archenemy': { players: '3 to 5 players · 1 against the rest', about: 'One archenemy with 40 life and a scheme deck, setting a scheme in motion each turn, against a team of everyone else. Best with four.' },
  'play/variants/archenemy/archenemycommander': { players: '3 to 5 players · 1 against the rest', about: 'Archenemy with Commander decks.' },
  'play/variants/archenemy/rumble': { players: '3 or 4 players', about: 'Everyone is an archenemy, with a scheme deck and 40 life, in a free-for-all.' },
  'play/variants/archenemy/rumblecommander': { players: '3 or 4 players', about: 'Archenemy Rumble with Commander decks.' },
  'play/variants/momir/momir': { players: CONSTRUCTED_TABLE, about: 'Every deck is 60 basic lands. Pay X and discard a land to make a random creature token with mana value X, once each turn. No deck to bring.' },
  'play/variants/momir/mojhosto': { players: CONSTRUCTED_TABLE, about: 'Momir Basic with two more avatars: Jhoira casts random instants or sorceries, Stonehewer Giant makes random Equipment. No deck to bring.' },
  'play/variants/twoheadedgiant/twoheadedgiant': { players: TEAM_TABLE, about: 'Each team shares one life total, starts at 30 and takes its turns together. A team loses at 15 poison counters.' },
  'play/variants/twoheadedgiant/twoheadedgiantcommander': { players: TEAM_TABLE, about: 'Two-Headed Giant with Commander decks: each team shares its life and its turns, and commander damage counts against the team.' },
  'play/variants/teamvsteam/teamvsteam': { players: TEAM_TABLE, about: "Two teams of two with Constructed decks. Each player has their own life and turn; teammates aren't opponents and win together." },
  'play/variants/teamvsteam/teamvsteamcommander': { players: TEAM_TABLE, about: "Team vs. Team with Commander decks: 40 life each, and teammates aren't opponents." },

  'play/variants/party/kingdoms': { players: '5 or 6 players', about: 'Commander with hidden roles. The King is public; a Knight protects them, Bandits want them dead, an Assassin wants everyone dead, and with six players a Usurper can take the throne.' },
  'play/variants/party/treachery': { players: '4 to 8 players', about: 'Commander with hidden identities: a public Leader, Guardians who protect them, Assassins who hunt them and a Traitor who wants to be last standing. Each identity card has its own ability.' },
  'play/variants/party/bang': { players: '5 to 7 or more players', about: 'Roles from the card game BANG!: a public Sheriff, a Deputy, Outlaws and a Renegade. Play it with Constructed decks, or with Commander decks as Kingdom BANG EDH.' },
  'play/variants/party/hitmen': { players: '3 or more players', about: 'Our version of Assassin, on top of any format: each player is secretly dealt a Mark, the one player they may attack and target.' },
  'play/variants/party/pileomagic': { players: '2 or more players', about: 'Our format: everyone draws from one huge shared library and fetches basic lands from outside the game. Last player standing wins.' },
  'play/variants/party/bang/bang': { players: '5 to 7 or more players', about: 'A Commander game with hidden roles: the Sheriff is public and goes first; the Deputies help them, the Outlaws hunt them, and the Renegade wants to be the last one standing. Roles are dealt in secret and revealed as players fall. Our tables seat five or six.' },
  'play/variants/party/bang/kingdombang': { players: '5 or 6 players', about: 'A mix of Kingdoms and BANG! roles, with Commander decks.' },

  'play/challenges/horde': { players: '1 to 4 survivors, as a team', about: 'Survivors share a life total against a deck that plays itself, and win by running it out of cards. Horde opens the game itself; Raid and Horde Cube are its staged and drafted forms.' },
  'play/challenges/hydra': { players: CHALLENGE_TABLE, about: "Wizards' Theros challenge deck. The Hydra never attacks: each untapped Head deals damage every turn, and cutting off a Head can grow more." },
  'play/challenges/god': { players: CHALLENGE_TABLE, about: "Wizards' Journey into Nyx challenge deck. Xenagos can't be harmed while any of his Revelers remain: strip away his followers, then defeat the god." },
  'play/challenges/battlethehorde': { players: '1 player, or more', about: "Wizards' Born of the Gods challenge deck: a self-running Minotaur horde." },
  'play/challenges/garruk': { players: 'One player, against Garruk', about: "Wizards' Magic 2015 prerelease challenge: Garruk the Slayer, an oversized planeswalker with 20 loyalty, makes wolves and hunts your creatures until you bring him down. Open an M15 prerelease pool to face him with, as at the prerelease, or bring any deck." },
  'play/challenges/horde/horde': { players: '1 to 4 survivors, as a team', about: 'Survivors share a life total against a deck that plays itself, and win by running it out of cards. Its rules are Classic Horde, Open Source, MTG Wiki or HordeMagic.com, or your own, against any Horde deck.' },
  'play/challenges/horde/raid': { players: 'Survivors, as a team', about: 'A staged Horde of fixed stages and bosses, with loot for the survivors.' },
  'play/challenges/horde/hordecube': { players: '1 to 4 players', about: 'A Grid Draft in which the Horde drafts too and keeps the leftovers; then the players face it, each with their own life total.' },
};

/** Where a menu's Back goes: its parent branch, else the main menu (null). */
export function menuBack(path) {
  if (!path || !path.includes('/')) return null;
  return path.slice(0, path.lastIndexOf('/'));
}

/** Moves a focus index by delta, wrapping around a menu of n entries. */
export function step(focus, delta, n) {
  if (n <= 0) return 0;
  return (((focus + delta) % n) + n) % n;
}

/**
 * The card fan's slots: the focused entry in the middle, up to `reach` neighbours each side,
 * wrapping around. Each entry appears at most once. Returns [{ index, offset }] left to right.
 */
export function fanSlots(n, focus, reach = 2) {
  if (n <= 0) return [];
  const left = Math.min(reach, Math.floor((n - 1) / 2));
  const right = Math.min(reach, n - 1 - left);
  const slots = [];
  for (let offset = -left; offset <= right; offset++) slots.push({ index: step(focus, offset, n), offset });
  return slots;
}

/** Short rules reminders the card fan shows along its bottom edge. */
export const TIPS = [
  'You can play only one land each turn.',
  'In Two-Headed Giant, teammates share one life total and take their turns together.',
  "A creature can't attack or use tap abilities the turn it comes under your control unless it has haste.",
  'Commander games start at 40 life, and your commander waits in the command zone.',
  'Infect deals damage to creatures as -1/-1 counters and to players as poison counters.',
];
