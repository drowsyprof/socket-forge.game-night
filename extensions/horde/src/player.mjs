// Plays the Horde's seat, as a person would with clicks: it passes priority, keeps its (empty) hand,
// casts what its rules cards cast, attacks with every creature and, with the Open Source planeswalker
// rule, sends some at the survivors' planeswalkers. Every other choice is made at random among the legal
// ones, as the Classic, Open Source and MTG Wiki rules say. Horde creatures that may block, by the deck's
// blocking rule, which its rules card enforces, each block an attacker chosen at random.

/**
 * The Open Source planeswalker attacks, for the Horde's player: if the survivors
 * control planeswalkers, flip a coin. Heads: the planeswalkers go in a random order, and each in turn
 * gets one attacker chosen at random for each of its loyalty counters, until the attackers run out; the
 * rest attack a survivor. Tails: every attacker attacks a survivor. Returns { assign, log } or null.
 */
export function planeswalkerAttacks(q, random = Math.random) {
  const walkers = q.defenders.filter(d => d.planeswalker);
  if (!walkers.length) return null;
  const survivor = q.defenders.find(d => d.player);
  if (!survivor) return null;
  const heads = random() < 0.5;
  const log = `The Horde flips a coin for the survivors' planeswalkers: ${heads ? 'heads, Horde creatures attack them.' : 'tails, every Horde creature attacks the survivors.'}`;
  const assign = {};
  const shuffle = a => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  const at = new Map();
  if (heads) {
    const pool = shuffle(q.attackers);
    let next = 0;
    for (const w of shuffle(walkers)) for (let i = 0; i < Math.max(0, w.loyalty ?? 0) && next < pool.length; i++) at.set(pool[next++].id, w.id);
  }
  for (const a of q.attackers) {
    const want = at.get(a.id) ?? survivor.id;
    const now = a.defender;
    const nowIsPlayer = q.defenders.find(d => d.id === now)?.player;
    if (!at.has(a.id) && nowIsPlayer) continue;
    if (want !== now) assign[a.id] = want;
  }
  return { assign, log };
}

/** How many times the player answers the same prompt before it stops trying something that Forge refuses. */
const SAME_PROMPT_TRIES = 3;
/** How long the player waits for Forge to answer a click before it looks at the prompt again. */
const RETRY_MS = 700;

/**
 * Plays the Horde's seat until its game ends or the seat closes.
 *
 * @param seat the library's Seat for the Horde
 * @param o.blocks the deck's blocking rule: none, defenders or any
 * @param o.planeswalkers whether the Open Source planeswalker attacks are on
 * @param o.say(text) puts a line in the table's chat as the Horde
 * @param o.random a function like Math.random
 * @param o.log(text) for the server's log
 */
export function playHorde(seat, { blocks = 'none', planeswalkers = false, say = () => {}, random = Math.random, log = () => {} } = {}) {
  let timer = null, busy = false, done = false;
  // What the player did on the current prompt, keyed by the prompt's decision: tries, attack and block steps.
  let current = { key: null, tries: 0, step: 0, want: null };

  const pick = a => a[Math.floor(random() * a.length)];
  const shuffle = a => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  const between = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1));
  const ref = s => { const [k, id] = String(s).split(':'); return { kind: k, id: Number(id) }; };
  const click = s => { const r = ref(s); return r.kind === 'player' ? seat.clickPlayer(r.id) : seat.clickCard(r.id); };

  const soon = () => { if (!done && !timer) timer = setTimeout(() => { timer = null; step().catch(e => log(`The Horde's player: ${e.message}`)); }, 80); };

  function promptKey(p, game) { return `${p.decision}|${p.input}|${game?.turn}|${game?.phase}`; }

  async function step() {
    if (busy || done) return;
    const p = seat.prompt, s = seat.state;
    if (!p?.input || !s?.board) return;
    const key = promptKey(p, s.board);
    if (key !== current.key) current = { key, tries: 0, step: 0, want: null };
    if (current.tries++ >= SAME_PROMPT_TRIES * 4) return;
    busy = true;
    try { await act(p, s); } finally {
      busy = false;
      // Forge may refuse a click without a new prompt or state, and a prompt that came while the player was
      // busy was passed over: look again in a moment.
      setTimeout(() => { if (current.key === key) soon(); }, RETRY_MS);
    }
  }

  async function act(p, s) {
    const g = s.board, me = s.me, sel = g.selection ?? {};
    switch (p.input) {
      case 'InputPassPriority': case 'InputConfirmMulligan':
        if (p.okEnabled) return seat.ok();
        return;
      case 'InputPayMana': case 'InputPayManaOfCostPayment':
        // The Horde has no mana: what it can't cast for free, it doesn't cast.
        if (p.cancelEnabled) return seat.cancel();
        return;
      case 'InputAttack': return attack(p, s);
      case 'InputBlock': return block(p, s);
      case 'InputConfirm':
        if (p.okEnabled && p.cancelEnabled) return random() < 0.5 ? seat.ok() : seat.cancel();
        return p.okEnabled ? seat.ok() : p.cancelEnabled ? seat.cancel() : undefined;
      default: return choose(p, g, me, sel);
    }
  }

  // Targets and cards from a list: a random number of them, from the fewest to the most allowed.
  async function choose(p, g, me, sel) {
    const targets = sel.targets ?? [], chosen = sel.chosen ?? [];
    const min = sel.min ?? 0, max = Math.min(sel.max ?? targets.length, targets.length + chosen.length);
    if (current.want == null) current.want = max >= min ? between(min, max) : min;
    const open = targets.filter(t => !chosen.includes(t));
    if (chosen.length < current.want && open.length && current.tries <= SAME_PROMPT_TRIES * 2) return click(pick(open));
    if (p.okEnabled) return seat.ok();
    if (p.cancelEnabled) return seat.cancel();
    if (open.length) return click(pick(open));
  }

  // Attacks: every creature, then the planeswalker split.
  async function attack(p, s) {
    const g = s.board, me = s.me;
    const mine = (g.combat?.attackers ?? []).filter(a => controllerOf(g, a.card) === me);
    if (current.step === 0) {
      current.step = 1;
      const meP = g.players.find(pl => pl.id === me);
      const able = (meP?.zones?.Battlefield ?? []).some(c => !c.tapped && /\bCreature\b/.test(c.type ?? ''));
      if (!mine.length && able) { await seat.attackWithEverything(); return; }
    }
    // Wait for the state with the attackers declared, a little.
    if (current.step === 1 && !mine.length && current.tries < 3) return;
    if (current.step === 1) {
      current.step = 2;
      if (planeswalkers && mine.length) {
        const q = attackQuestion(g, me, mine);
        const r = q && planeswalkerAttacks(q, random);
        if (r) {
          say(r.log);
          for (const [card, to] of Object.entries(r.assign)) {
            await click(to);
            await seat.clickCard(Number(card));
          }
          soon();
          return;
        }
      }
    }
    if (p.okEnabled) return seat.ok();
  }

  // The defenders of the Horde's attack, as horde.planeswalkerAttacks takes them.
  function attackQuestion(g, me, mine) {
    const survivors = g.players.filter(pl => pl.id !== me && !pl.lost);
    if (!survivors.length) return null;
    const defenders = survivors.map(pl => ({ id: `player:${pl.id}`, player: true }));
    for (const pl of survivors) for (const c of pl.zones?.Battlefield ?? []) {
      if (/\bPlaneswalker\b/.test(c.type ?? '')) defenders.push({ id: `card:${c.id}`, planeswalker: true, loyalty: c.counters?.Loyalty ?? c.counters?.LOYALTY ?? 0 });
    }
    return { attackers: mine.map(a => ({ id: a.card, defender: a.defender })), defenders };
  }

  // Blocks: each Horde creature that may block takes an attacker at random. If Forge refuses the
  // blocks (a creature that must be blocked by two, say), they are taken back and the Horde doesn't block.
  async function block(p, s) {
    const g = s.board, me = s.me;
    const attackers = g.combat?.attackers ?? [];
    if (blocks === 'none' || !attackers.length) return p.okEnabled ? seat.ok() : undefined;
    if (current.step === 0) {
      current.step = 1;
      const meP = g.players.find(pl => pl.id === me);
      let blockers = (meP?.zones?.Battlefield ?? []).filter(c => !c.tapped && /\bCreature\b/.test(c.type ?? ''));
      if (blocks === 'defenders') blockers = blockers.filter(c => (c.keywords ?? []).some(k => /^defender$/i.test(k.name ?? '')));
      for (const b of shuffle(blockers)) {
        const a = pick(attackers);
        await seat.clickCard(a.card);
        await seat.clickCard(b.id);
      }
      soon();
      return;
    }
    if (current.step === 1) { current.step = 2; if (p.okEnabled) return seat.ok(); return; }
    // Refused: take the blocks back, then declare none.
    if (current.step === 2) {
      current.step = 3;
      for (const a of attackers) for (const b of a.blockers ?? []) { await seat.clickCard(a.card); await seat.clickCard(b); }
      soon();
      return;
    }
    if (p.okEnabled) return seat.ok();
  }

  function controllerOf(g, cardId) {
    for (const pl of g.players) for (const c of pl.zones?.Battlefield ?? []) if (c.id === cardId) return c.controller ?? pl.id;
    return null;
  }

  // Questions: a random legal answer.
  function answer(q) {
    const d = q.data, n = q.options.length;
    try {
      switch (q.kind) {
        case 'choose': {
          if (d.numbers) return q.chooseNumber(between(d.numbers.min, d.numbers.max));
          const k = between(Math.min(q.min, n), Math.min(q.max, n));
          return q.choose(shuffle([...Array(n).keys()]).slice(0, k).sort((a, b) => a - b));
        }
        case 'confirm': return q.confirm(random() < 0.5);
        case 'option': return q.pick(Math.floor(random() * n));
        case 'order': return q.order(shuffle([...Array(n).keys()]));
        case 'assign': return q.assign(assignment(d));
        case 'input': return q.input(d.initial ?? (d.numeric ? '0' : ''));
        case 'reveal': return q.done();
        case 'sideboard': return q.sideboard((d.cards ?? []).map(c => c.main ?? 0));
        default: return q.answer(null);
      }
    } catch (e) { log(`The Horde's player could not answer a ${q.kind} question: ${e.message}`); }
  }

  // Damage: lethal to each in order, the rest to the last (the defender, when it may take any).
  function assignment(d) {
    const opts = d.options ?? [];
    const out = opts.map(() => 0);
    let left = d.amount ?? 0;
    if (!opts.length) return out;
    if (d.rules?.atLeastOne) for (let i = 0; i < opts.length && left > 0; i++) { out[i] = 1; left--; }
    const last = opts.length - 1;
    for (let i = 0; i < opts.length && left > 0; i++) {
      if (i === last) break;
      const need = Math.max(0, Math.min(opts[i].max ?? Infinity, opts[i].lethal ?? 1) - out[i]);
      const give = Math.min(need, left);
      out[i] += give; left -= give;
    }
    out[last] += left;
    return out;
  }

  const offs = [
    seat.on('prompt', soon),
    seat.on('state', soon),
    seat.on('question', q => setTimeout(() => { if (!q.answered && !done) answer(q); }, 40)),
    seat.on('gameOver', () => stop()),
  ];
  // Questions already open when the player starts.
  for (const q of seat.questions) answer(q);
  soon();

  function stop() {
    if (done) return;
    done = true;
    if (timer) clearTimeout(timer);
    for (const off of offs) off();
  }
  return { stop };
}
