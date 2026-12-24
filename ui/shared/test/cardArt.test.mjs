import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RETRY_DELAYS, retryDelay, tryUrl, plateLines } from '../src/cards/cardArt.js';

test('a failed image is asked for again a few seconds later, then left to the text plate', () => {
  assert.equal(retryDelay(0), null);
  assert.equal(retryDelay(1), RETRY_DELAYS[0]);
  assert.equal(retryDelay(RETRY_DELAYS.length), RETRY_DELAYS.at(-1));
  assert.equal(retryDelay(RETRY_DELAYS.length + 1), null);
  assert.equal(retryDelay(1, []), null);
});

test('each new try has its own URL, so the browser asks the server again', () => {
  const url = '/img?key=c%3AA-Druid%20Class%7CAFR%7C1';
  assert.equal(tryUrl(url, 0), url);
  assert.equal(tryUrl(url, 1), `${url}&try=1`);
  assert.equal(tryUrl(url, 2), `${url}&try=2`);
  assert.equal(tryUrl('/x.jpg', 1), '/x.jpg?try=1');
  assert.equal(tryUrl(null, 1), null);
});

test("the text plate shows the card's flavor name, cost, type, text and stats", () => {
  assert.deepEqual(plateLines({ name: 'A-Druid Class', cost: '{1}{G}', type: 'Enchantment — Class', text: 'You may play an additional land on each of your turns.' }),
    { name: 'A-Druid Class', cost: '{1}{G}', type: 'Enchantment — Class', text: 'You may play an additional land on each of your turns.', pt: '' });
  assert.equal(plateLines({ name: 'Godzilla, King of the Monsters', flavorName: 'Zilortha, Strength Incarnate' }).name, 'Zilortha, Strength Incarnate');
  assert.equal(plateLines({ name: 'Grizzly Bears', pt: '2/2' }).pt, '2/2');
  assert.equal(plateLines(null), null);
});

test('a drawn card shrinks a long text to fit', async () => {
  const { textSize } = await import('../src/cards/cardArt.js');
  assert.equal(textSize('Short.'), 6);
  assert.equal(textSize(undefined), 6);
  assert.ok(textSize('word '.repeat(80)) < 6);
  assert.equal(textSize('One.\n\nTwo.'), 6, "the empty lines between abilities don't count");
  assert.ok(textSize('word '.repeat(2000)) >= 2.5, 'never too small to read');
});
