import assert from 'node:assert/strict';
import { test } from 'node:test';
import { playHorde } from '../src/player.mjs';

/** A seat as the library has it, as far as the player uses it. */
function seatWith(ok) {
  const handlers = {};
  const seat = { state: { me: 1, board: { turn: 1, phase: 'MAIN1', players: [] } }, prompt: null, questions: [], ok };
  seat.on = (event, f) => { (handlers[event] ??= []).push(f); return () => {}; };
  seat.show = decision => { seat.prompt = { input: 'InputPassPriority', okEnabled: true, decision }; for (const f of handlers.prompt) f(seat.prompt); };
  seat.close = () => { for (const [event, fs] of Object.entries(handlers)) if (event !== 'prompt' && event !== 'state' && event !== 'question') for (const f of fs) f({}); };
  return seat;
}

test('the next prompt is answered when it came while a click was being refused', async () => {
  const answered = [];
  const seat = seatWith(async () => {
    const { decision } = seat.prompt;
    if (decision === 1) {
      seat.show(2);
      await new Promise(r => setTimeout(r, 200));
      throw new Error('That was for an earlier prompt.');
    }
    answered.push(decision);
    seat.prompt = null;
  });
  playHorde(seat);
  seat.show(1);
  await new Promise(r => setTimeout(r, 1300));
  seat.close();
  assert.deepEqual(answered, [2]);
});
