// The Horde's token cards. "Token" is not a card type, so a token card in a Horde's library is a card of a
// type the Horde's deck chooses, Creature unless it says. When it would enter the battlefield it is set
// aside and its token is created; an instant or sorcery makes its token as it resolves. Every token card
// has the SVar HordeToken with its token's script, which the Horde's rules find it by.
//
// A deck says in its tags how many of each token it has (tokensOf in rules.mjs). A token card is named
// "Horde" and the token's name (Horde Zombie). When Forge has several tokens of one name, the one with the
// shortest script name, then the first by the alphabet, keeps the plain name, and the others add their
// script: Horde Zombie (u_2_2_zombie). Decklists as text have those names, and so do decks made before
// the tags, as cards.
//
// Forge has no such cards. The program makes those that a game's library needs as the game starts.

const COLORS = { W: 'white', U: 'blue', B: 'black', R: 'red', G: 'green' };
const SUPERTYPES = ['Legendary', 'Snow', 'Basic'], CARD_TYPES = ['Creature', 'Artifact', 'Enchantment', 'Land', 'Planeswalker', 'Battle'];

const byScriptName = (a, b) => a.script.length - b.script.length || (a.script < b.script ? -1 : a.script > b.script ? 1 : 0);

/** The token that each token card makes, by the card's name. `tokens` is what the server answers to `listTokens`. */
export function byCardName(tokens) {
  const out = new Map();
  for (const t of [...tokens].sort(byScriptName)) {
    const name = `Horde ${t.name}`;
    out.set(out.has(name) ? `${name} (${t.script})` : name, t);
  }
  return out;
}

/** A Horde deck with its tokens among its cards, by their cards' names. `tokens` is how many of each, by script. */
export function withTokenCards(deck, tokens, cards) {
  const names = new Map([...cards].map(([name, t]) => [t.script, name]));
  const lines = Object.entries(tokens).map(([script, count]) => {
    if (!names.has(script)) throw new RangeError(`The Horde's deck has a token that Forge doesn't have: ${script}.`);
    return { name: names.get(script), count };
  });
  return { ...deck, sections: { ...deck.sections, Main: [...(deck.sections?.Main ?? []), ...lines] } };
}

function colorWords(letters) {
  const words = [...letters].map(c => COLORS[c]);
  if (words.length < 2) return words[0] ?? 'colorless';
  if (words.length === 2) return words.join(' and ');
  return `${words.slice(0, -1).join(', ')}, and ${words.at(-1)}`;
}

/** The words of a type line, without its dash. */
const typeWords = t => t.type.split(/\s+/).filter(w => w !== '-');

/** What the card makes, for its text: "a 2/2 black Zombie creature token". */
export function describe(t) {
  const words = typeWords(t);
  const cardTypes = words.filter(w => CARD_TYPES.includes(w)), supertypes = words.filter(w => SUPERTYPES.includes(w));
  const subtypes = words.filter(w => !CARD_TYPES.includes(w) && !SUPERTYPES.includes(w));
  const s = [...(t.pt ? [t.pt] : []), colorWords(t.colors), ...supertypes.map(w => w.toLowerCase()), ...subtypes, ...cardTypes.map(w => w.toLowerCase()), 'token'].join(' ');
  return (/^[aeiou8]/i.test(s) ? 'an ' : 'a ') + s;
}

/** A Creature token card has the token's creature types, when the token is a creature. */
function creatureLine(t) {
  const words = typeWords(t);
  if (!words.includes('Creature')) return 'Creature';
  return ['Creature', ...words.filter(w => !SUPERTYPES.includes(w) && !CARD_TYPES.includes(w))].join(' ');
}

/** The script of a token's card in a type, in Forge's card script language. */
export function cardScript(t, name, type) {
  const makes = describe(t), spell = type === 'Instant' || type === 'Sorcery';
  const lines = [`Name:${name}`, 'ManaCost:no cost'];
  if (t.colors) lines.push(`Colors:${[...t.colors].map(c => COLORS[c]).join(',')}`);
  if (type === 'Creature') lines.push(`Types:${creatureLine(t)}`, `PT:${t.pt ?? '0/0'}`);
  else lines.push(`Types:${type}`);
  lines.push(`SVar:HordeToken:${t.script}`);
  if (spell) lines.push(`A:SP$ Token | TokenScript$ ${t.script} | TokenOwner$ You | SpellDescription$ Create ${makes}.`);
  else lines.push(
    `R:Event$ Moved | ValidCard$ Card.Self | Destination$ Battlefield | ReplaceWith$ DBSetAside | Description$ If CARDNAME would enter, exile it instead and create ${makes}.`,
    'SVar:DBSetAside:DB$ ChangeZone | Hidden$ True | Origin$ All | Destination$ Exile | Defined$ ReplacedCard | SubAbility$ DBToken',
    `SVar:DBToken:DB$ Token | TokenScript$ ${t.script} | TokenOwner$ You`,
  );
  lines.push(
    'R:Event$ Moved | ValidCard$ Card.Self | Destination$ Graveyard | ReplaceWith$ DBExile | Description$ If CARDNAME would be put into a graveyard, exile it instead.',
    'SVar:DBExile:DB$ ChangeZone | Hidden$ True | Origin$ All | Destination$ Exile | Defined$ ReplacedCard',
    'AI:RemoveDeck:All',
    `Oracle:${spell ? `Create ${makes}.` : `If ${name} would enter, exile it instead and create ${makes}.`}\\nIf ${name} would be put into a graveyard, exile it instead.`,
  );
  return `${lines.join('\n')}\n`;
}
