// A server for the tests: it takes the page's connection, welcomes it and answers its requests from
// `answers` (a message's type to a function of the message, whose result is the answer). It keeps
// everything the page sent in `sent`.
import { connect } from '../src/connection.js';

export async function fakeServer({ welcome = {}, answers = {} } = {}) {
  const sent = [];
  let page;
  const say = message => page.dispatchEvent(Object.assign(new Event('message'), { data: JSON.stringify(message) }));
  globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
  globalThis.WebSocket = class extends EventTarget {
    readyState = 1;
    constructor() { super(); page = this; queueMicrotask(() => this.dispatchEvent(new Event('open'))); }
    send(text) {
      const { ref, ...m } = JSON.parse(text);
      if (m.type !== 'hello') sent.push(m);
      queueMicrotask(() => {
        if (m.type === 'hello') say({ type: 'welcome', ref, protocol: 1, player: { id: 'p1', name: 'Ann' }, playerKey: 'key', admin: true, modes: [], ...welcome });
        else say({ type: 'done', ...answers[m.type]?.(m), ref });
      });
    }
    close() { this.dispatchEvent(new Event('close')); }
  };
  await connect({}, 'http://localhost:7171');
  return {
    sent, say,
    /** What was sent of a type since the last call, without the type. */
    take(type) {
      const found = sent.filter(m => m.type === type).map(({ type: _, ...m }) => m);
      sent.splice(0, sent.length, ...sent.filter(m => m.type !== type));
      return found;
    },
  };
}
