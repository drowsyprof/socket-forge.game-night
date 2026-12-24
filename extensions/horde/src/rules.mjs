// A Horde's rules. The published rulesets are one game with different settings, so each is a preset of these.
// They come in two halves: the table's, which the lobby's leader chooses, and the Horde deck's own, which
// its `horde:` tags hold. Each setting that differs is a rules card in the Horde's command zone (cards/).

export const MAX_SURVIVORS = 4;

const CORE = 'Horde Rules';
const SETUP = [null, 'Horde Setup: One Turn', 'Horde Setup: Two Turns', 'Horde Setup: Three Turns', 'Horde Setup: Four Turns'];
const WAVES = { tokens: 'Horde Wave: Tokens and a Card', uncommon: 'Horde Wave: Until Uncommon' };
const BLOCKS = { none: "Horde Can't Block", defenders: 'Horde Blocks with Defenders', any: null };
const FALLS = { creatures: 'Horde Falls: Library and Creatures', hand: 'Horde Falls: Library, Hand and Creatures', battlefield: 'Horde Falls: Library and Battlefield' };
const TOKEN_TYPES = ['Creature', 'Artifact', 'Enchantment', 'Instant', 'Sorcery'];

/** The ids of the ban lists in ban-lists/. */
const OPEN_SOURCE = 'horde:Open Source and MTG Wiki', HORDEMAGIC = 'horde:HordeMagic.com';

/**
 * The published rulesets. `life` and `setupTurns` are for one, two, three and four survivors.
 * classic: https://www.quietspeculation.com/2011/09/horde-magic-a-new-way-to-play-magic-and-survive-zombie-invasions/
 * opensource: https://www.quietspeculation.com/2011/10/horde-magic-an-open-source-project/
 * wiki: https://mtg.fandom.com/wiki/Horde_Magic
 * hordemagic: https://hordemagic.com/basic-horde-rules/
 */
export const PRESETS = {
  classic: { life: [20, 40, 60, 80], setupTurns: [3, 3, 3, 3], falls: 'creatures', lifeLossMills: false, planeswalkers: false, bans: '' },
  opensource: { life: [20, 40, 60, 80], setupTurns: [3, 3, 2, 2], falls: 'creatures', lifeLossMills: false, planeswalkers: true, bans: OPEN_SOURCE },
  wiki: { life: [20, 40, 60, 80], setupTurns: [3, 3, 3, 3], falls: 'hand', lifeLossMills: true, planeswalkers: false, bans: OPEN_SOURCE },
  hordemagic: { life: [100, 85, 70, 55], setupTurns: [3, 3, 3, 3], falls: 'battlefield', lifeLossMills: false, planeswalkers: false, bans: HORDEMAGIC },
};

/**
 * The options to change when the leader has changed one, or the number of survivors: a published
 * ruleset brings its own, and life and setup turns go by the number of survivors. For the leader's own
 * rules, `data` remembers those two for each number of survivors. They start as the last ruleset's.
 */
export function setOptions(options, survivors, data) {
  const at = Math.min(survivors, MAX_SURVIVORS) - 1, preset = PRESETS[options.ruleset];
  const life = [...(preset ?? data ?? PRESETS.classic).life], setupTurns = [...(preset ?? data ?? PRESETS.classic).setupTurns];
  if (!preset) {
    // What the options say now was chosen for as many survivors as there were the last time.
    const before = data?.at ?? at;
    life[before] = options.life;
    setupTurns[before] = options['setup-turns'];
  }
  const set = { life: life[at], 'setup-turns': setupTurns[at] };
  if (preset) Object.assign(set, { falls: preset.falls, 'life-loss-mills': preset.lifeLossMills, planeswalkers: preset.planeswalkers });
  // A new ruleset brings its ban list, and the leader can choose another after that.
  if (preset && (data ? data.ruleset !== options.ruleset : !options.bans)) set.bans = preset.bans;
  return { options: set, data: { ruleset: options.ruleset, at, life, setupTurns } };
}

/** The table's rules, from the mode's options (extension.json). */
export const tableRules = options => ({
  life: options.life, setupTurns: options['setup-turns'], falls: options.falls, lifeLossMills: options['life-loss-mills'], planeswalkers: options.planeswalkers,
});

const TAG = 'horde:';
/** A Horde deck's rules where its tags say nothing. */
export const DEFAULT_DECK = { library: [0, 0, 0, 0], wave: 'tokens', block: 'none', noHand: false, tokenType: 'Creature' };

function check(r) {
  if (r.library.length !== MAX_SURVIVORS || r.library.some(n => !Number.isInteger(n) || n < 0 || n > 999)) throw new RangeError('A Horde deck needs how many of its cards to use for one, two, three and four survivors.');
  if (!(r.wave in WAVES)) throw new RangeError(`A Horde deck has no wave "${r.wave}".`);
  if (!(r.block in BLOCKS)) throw new RangeError(`A Horde deck has no blocking rule "${r.block}".`);
  if (!TOKEN_TYPES.includes(r.tokenType)) throw new RangeError(`Token cards can be ${TOKEN_TYPES.join(', ')}.`);
  return r;
}

/** A Horde deck's rules from its tags, such as `horde:wave=uncommon`. Throws for one it can't read. */
export function deckRules(tags = []) {
  const v = Object.fromEntries(tags.filter(t => t.toLowerCase().startsWith(TAG) && t.includes('=')).map(t => {
    const at = t.indexOf('=');
    return [t.slice(TAG.length, at).trim().toLowerCase(), t.slice(at + 1).trim()];
  }));
  return check({
    library: v.library ? v.library.split('/').map(Number) : [...DEFAULT_DECK.library],
    wave: v.wave?.toLowerCase() ?? DEFAULT_DECK.wave,
    block: v.block?.toLowerCase() ?? DEFAULT_DECK.block,
    noHand: v.hand?.toLowerCase() === 'none',
    tokenType: v.tokens ?? DEFAULT_DECK.tokenType,
  });
}

const TOKEN = 'horde:token:';
const isToken = t => t.toLowerCase().startsWith(TOKEN);
/** The most of one token that a deck can have. */
export const MAX_TOKENS = 999;

/** How many of each token a Horde deck has, by the token's script, from tags such as `horde:token:b_2_2_zombie=55`. Throws for one it can't read. */
export function tokensOf(tags = []) {
  return Object.fromEntries(tags.filter(isToken).map(t => {
    const [, script, count] = /^([a-z0-9_]+)=(\d{1,3})$/.exec(t.slice(TOKEN.length).trim().toLowerCase()) ?? [];
    if (!Number(count)) throw new RangeError(`A Horde deck has a token that can't be read: "${t}".`);
    return [script, Number(count)];
  }));
}

/** Tags with these tokens in place of those they have: how many of each, by script. */
export function withTokens(tags, tokens) {
  const has = Object.entries(tokens ?? {}).filter(([, n]) => n > 0).sort(([a], [b]) => (a < b ? -1 : 1));
  return [...tags.filter(t => !isToken(t)), ...has.map(([script, n]) => `${TOKEN}${script}=${n}`)];
}

/** Tags with these rules in place of the Horde rules they have. Its tokens stay. */
export function withDeckRules(tags, rules) {
  const r = check({ ...DEFAULT_DECK, ...rules });
  // Commas separate Forge's tags, so slashes separate the numbers.
  return [...tags.filter(t => !t.toLowerCase().startsWith(TAG) || isToken(t)), `${TAG}library=${r.library.join('/')}`, `${TAG}wave=${r.wave}`, `${TAG}block=${r.block}`, `${TAG}hand=${r.noHand ? 'none' : 'yes'}`, `${TAG}tokens=${r.tokenType}`];
}

/** The cards in the Horde's command zone. */
export function rulesCards(table, deck) {
  return [
    CORE, SETUP[table.setupTurns], WAVES[deck.wave], BLOCKS[deck.block], FALLS[table.falls],
    table.lifeLossMills && 'Horde Life Loss Mills', deck.noHand && 'Horde Has No Hand', table.planeswalkers && 'Horde Attacks Planeswalkers',
  ].filter(Boolean);
}

/** The Horde's library for one game: its deck's cards for this many survivors, chosen at random. */
export function library(deck, rules, survivors, random = Math.random) {
  const cards = (deck.sections.Main ?? []).flatMap(c => Array.from({ length: c.count }, () => c));
  const size = rules.library[survivors - 1] || cards.length;
  if (!cards.length) throw new RangeError("The Horde's deck has no cards.");
  if (size > cards.length) throw new RangeError(`The Horde's deck has ${cards.length} cards, and ${survivors === 1 ? 'one survivor needs' : `${survivors} survivors need`} ${size}.`);
  for (let i = cards.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [cards[i], cards[j]] = [cards[j], cards[i]]; }
  const lines = new Map();
  for (const c of cards.slice(0, size)) {
    const { count, ...card } = c;
    const key = JSON.stringify(card), line = lines.get(key);
    if (line) line.count++; else lines.set(key, { ...card, count: 1 });
  }
  return { name: deck.name ?? 'The Horde', tags: deck.tags ?? [], sections: { Main: [...lines.values()] } };
}
