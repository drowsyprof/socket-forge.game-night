// A Horde deck's tokens: how many of each it has, beside its cards. The deck's tags keep them
// (@game-night/horde/rules), and Horde makes a card of each as a game starts. Which printing each is
// shown in is the deck's token art, as for any deck (deckEdit.js).
//
// The editor has them in `deck.hordeTokens`, the counts by Forge's script for the token. Decklists as
// text have them as lines such as `55 Horde Zombie`, by their cards' names (@game-night/horde/tokens).
import { MAX_TOKENS, tokensOf } from '@game-night/horde/rules';
import { byCardName } from '@game-night/horde/tokens';
import { chooseTokenArt, tokenRows } from './deckEdit.js';

/** Sets how many of a token the deck has. */
export function setToken(deck, script, n) {
  const count = Math.min(MAX_TOKENS, Math.max(0, Math.round(Number(n)) || 0));
  const { [script]: _old, ...others } = deck.hordeTokens ?? {};
  deck.hordeTokens = count ? { ...others, [script]: count } : others;
}
export const tokensIn = (deck, script) => deck.hordeTokens?.[script] ?? 0;

const sum = tokens => Object.values(tokens ?? {}).reduce((a, n) => a + n, 0);
/** How many tokens the deck has. They count toward its size. */
export const tokenCount = deck => (deck.kind === 'hordedeck' ? sum(deck.hordeTokens) : 0);
/** The same for a deck of the list, by its tags. */
export function listedTokens(tags) {
  try { return sum(tokensOf(tags)); } catch { return 0; }
}

/**
 * The deck's tokens to list: those it has, then those that its cards make (`made`, the deck check's).
 * Each has its count and what `all`, Forge's tokens, says of it, in the printing the deck chose.
 */
export function hordeTokenRows(deck, all, made = []) {
  const facts = new Map((all ?? []).map(t => [t.script, t]));
  const has = Object.keys(deck.hordeTokens ?? {}).map(script => facts.get(script) ?? { script, name: script });
  const rest = made.filter(t => !tokensIn(deck, t.script)).map(t => facts.get(t.script) ?? t);
  const row = t => ({ ...t, ...tokenRows([t], deck)[0], count: tokensIn(deck, t.script) });
  return [...has.map(row).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)), ...rest.map(row)];
}

const COLORS = { W: 'white', U: 'blue', B: 'black', R: 'red', G: 'green' };
const wordsOf = t => [t.name, t.type, t.pt, t.colors ? [...t.colors].map(c => COLORS[c]).join(' ') : 'colorless', t.text].join(' ').toLowerCase();

/** The tokens with every word typed in their name, type, power and toughness, colors or text; those named so first. */
export function findTokens(all, typed) {
  const words = typed.toLowerCase().split(/\s+/).filter(Boolean);
  const named = t => (words.length && t.name.toLowerCase().startsWith(words[0]) ? 0 : 1);
  return (all ?? []).filter(t => { const s = wordsOf(t); return words.every(w => s.includes(w)); })
    .sort((a, b) => named(a) - named(b) || a.name.localeCompare(b.name) || a.script.length - b.script.length);
}

/** Tokens that the deck has as cards, as decks did before the tags, become its tokens. */
export function takeTokenCards(deck, all) {
  const cards = byCardName(all);
  deck.sections.Main = deck.sections.Main.filter(c => {
    const token = cards.get(c.name);
    if (token) setToken(deck, token.script, tokensIn(deck, token.script) + c.count);
    return !token;
  });
}

/** The deck's tokens as lines of a decklist. With `printings`, each has the set and number the deck chose for it. */
export function tokenLines(deck, all, { printings = false } = {}) {
  const names = new Map([...byCardName(all)].map(([name, t]) => [t.script, name]));
  return Object.entries(deck.hordeTokens ?? {}).map(([script, n]) => {
    const art = printings ? deck.tokenArt?.[script] : null;
    return `${n} ${names.get(script) ?? script}${art ? ` (${art.set}) ${art.number}` : ''}`;
  });
}

/** A decklist with token lines put at the end of its main deck. */
export function withTokenLines(text, lines) {
  if (!lines.length) return text;
  const at = text.search(/^Sideboard\b/m);
  const [main, rest] = at < 0 ? [text, ''] : [text.slice(0, at), text.slice(at)];
  return `${[main.trimEnd(), ...lines].filter(Boolean).join('\n')}\n${rest ? `\n${rest}` : ''}`;
}

/** Splits a decklist: the token lines it has (`{ script, count, art }`), and the text without them, which Forge can read. */
export function readTokenLines(text, all) {
  const cards = new Map([...byCardName(all)].map(([name, t]) => [name.toLowerCase(), t]));
  const tokens = [], rest = [];
  for (const line of text.split(/\r?\n/)) {
    const [, count, whole] = /^\s*(\d+)\s*x?\s+(horde .+?)\s*$/i.exec(line) ?? [];
    // A set is in capitals, and the script that some names end with is not.
    const [, name, set, number] = /^(.+?)\s+\(([A-Z0-9_]+)\)(?:\s+(\S+))?$/.exec(whole ?? '') ?? [];
    const token = cards.get(whole?.toLowerCase()) ?? cards.get(name?.toLowerCase());
    if (token) tokens.push({ script: token.script, count: Number(count), art: set && number ? { set, number } : null });
    else rest.push(line);
  }
  return { tokens, text: rest.join('\n') };
}

/** Puts the token lines that were read into the deck, in place of its tokens or added to them. Returns how many tokens. */
export function applyTokenLines(deck, tokens, { replace = false } = {}) {
  if (replace) deck.hordeTokens = {};
  for (const t of tokens) {
    setToken(deck, t.script, tokensIn(deck, t.script) + t.count);
    if (t.art) chooseTokenArt(deck, t.script, t.art);
  }
  return tokens.reduce((n, t) => n + t.count, 0);
}
