// Card images that may not come: the retry schedule for CardArt.vue.
//
// The server answers /img with 404 both when there is no picture of a printing (Scryfall hasn't
// got it: Alchemy's rebalanced cards, custom cards) and when a download failed this time (network
// error, Scryfall's API rate limit). The page can't tell which from an <img>, so it asks again a
// couple of times, a few seconds apart. A printing the server knows has no picture is answered at
// once from its memory, so asking again costs nothing. Then the card's text plate stays.

/** Milliseconds to wait before each new try after a failure; when they run out, the plate stays. */
export const RETRY_DELAYS = [3000, 10000];

/** The wait before try number `failures` (1 after the first failure), or null to give up. */
export function retryDelay(failures, delays = RETRY_DELAYS) {
  return failures >= 1 && failures <= delays.length ? delays[failures - 1] : null;
}

/**
 * The image URL for a try: the same URL the first time, then with a `try` parameter, which the
 * host ignores, so the browser asks again instead of reusing its failed answer.
 */
export function tryUrl(url, tries) {
  if (!url || !tries) return url;
  return `${url}${url.includes('?') ? '&' : '?'}try=${tries}`;
}

/** The lines of a card's text plate: name, cost, type, rules text, power/toughness or loyalty. */
export function plateLines(card) {
  if (!card) return null;
  return {
    name: card.flavorName ?? card.name ?? '',
    cost: card.cost || '',
    type: card.type || '',
    text: card.text || '',
    pt: card.pt || '',
  };
}

/** A drawn card's text in paragraphs: Forge puts an empty line between a card's abilities. */
export const paragraphs = text => (text ?? '').split(/\n+/).map(p => p.trim()).filter(Boolean);

/**
 * The size of a drawn card's text (DrawnCard.vue), in hundredths of the card's width: as large as
 * fits the text box, down to what can still be read. A letter is about half as wide as it is tall, and
 * each paragraph has GAP of a line above it.
 */
export function textSize(text) {
  const WIDTH = 80, HEIGHT = 60, LINE = 1.25, GAP = 0.4, LETTER = 0.5, LARGEST = 6, SMALLEST = 2.6;
  const lines = size => paragraphs(text).reduce((n, p) => n + GAP + Math.ceil(p.length * LETTER * size / WIDTH), 0);
  let size = LARGEST;
  while (size > SMALLEST && lines(size) * size * LINE > HEIGHT) size -= 0.1;
  return Math.round(size * 10) / 10;
}
