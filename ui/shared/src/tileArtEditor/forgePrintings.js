// Which printings Forge has, read from its res/ folder: the tile art editor offers only art the server
// can show. The server finds a 'Name|SET' printing with Forge's CardDb, which looks the set up by its Code,
// Code2 or Alias (CardEdition.Collection.get) and, when that edition doesn't print the card, shows
// another printing of it; a card with no script it can't show at all.
// Depends on Forge's file formats: editions/*.txt (a [metadata] section with Code=, Code2= and Alias=,
// then sections of "<number> <rarity> <name> @<artist>" lines) and cardsfolder/**/*.txt (a "Name:"
// line, the front face first).

/** A card name's key: its front face, lower case ("Fire // Ice" → "fire"). */
export const nameKey = name => name.split(' // ')[0].trim().toLowerCase();

/** An edition file's codes (Code, Code2, Alias) and the names of the cards it prints: { codes, names }. */
export function editionPrintings(text) {
  let section = '';
  const codes = new Set();
  const names = new Set();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const head = line.match(/^\[(.+)\]$/);
    if (head) { section = head[1].toLowerCase(); continue; }
    if (section === 'metadata') {
      const c = line.match(/^(?:Code|Code2|Alias)=(.+)$/i);
      if (c && c[1].trim()) codes.add(c[1].trim().toUpperCase());
      continue;
    }
    if (section === 'tokens') continue;
    const card = line.match(/^\S+ \S+ (.+?)(?: @.*)?$/);
    if (card) names.add(nameKey(card[1]));
  }
  return { codes: [...codes], names: [...names] };
}

/** The name a card script gives its card (its front face), or null. */
export function scriptName(text) {
  const m = text.match(/^Name:(.+)$/m);
  return m ? nameKey(m[1]) : null;
}

/** An index of printings, from edition files and script names: a Set of "name" and "name|CODE" keys. */
export function printingIndex(editions, scriptNames) {
  const index = new Set(scriptNames);
  for (const { codes, names } of editions) {
    for (const n of names) if (index.has(n)) for (const c of codes) index.add(`${n}|${c}`);
  }
  return index;
}

/**
 * What Forge shows for a 'Name|SET' art: 'printing' when it has that printing, 'other' when it has
 * the card but shows another printing's art, 'none' when it has no such card.
 */
export function forgePrinting(index, art) {
  const [name, set] = art.split('|');
  if (!index.has(nameKey(name))) return 'none';
  return set && index.has(`${nameKey(name)}|${set.trim().toUpperCase()}`) ? 'printing' : 'other';
}
