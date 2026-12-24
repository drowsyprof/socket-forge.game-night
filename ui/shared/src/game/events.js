// Game events found by comparing one state with the next. The match screen turns these into
// effects (a cast spell shown large, attackers swinging) and sounds.

/**
 * @param before previous game ({ game, me }) or null
 * @param after  new game ({ game, me })
 * @returns array of events: { type: 'cast'|'land'|'attack'|'damage'|'combatDamage'|'turn'|'myTurn', ... }
 */
export function diff(before, after) {
  const out = [];
  const a = after?.board, b = before?.board;
  if (!a || !b) return out;
  const me = after.me;

  // Spells and abilities newly on the stack.
  const oldStack = new Set(b.stack.map(s => s.id));
  for (const s of a.stack) if (!oldStack.has(s.id)) out.push({ type: 'cast', item: s, mine: s.controller === me });

  // Lands that entered the battlefield.
  const oldBf = new Set(b.players.flatMap(p => p.zones.Battlefield.map(c => c.id)));
  for (const p of a.players) for (const c of p.zones.Battlefield) {
    if (!oldBf.has(c.id) && /\bLand\b/.test(c.type || '')) out.push({ type: 'land', card: c, mine: p.id === me });
  }

  // Attackers declared.
  const oldAtk = (b.combat?.attackers ?? []).length, newAtk = (a.combat?.attackers ?? []).length;
  if (newAtk > 0 && oldAtk === 0) out.push({ type: 'attack', count: newAtk });

  // Combat damage: the damage step begins with attackers in combat.
  const dmgSteps = ['COMBAT_FIRST_STRIKE_DAMAGE', 'COMBAT_DAMAGE'];
  if (dmgSteps.includes(a.phase) && a.phase !== b.phase && newAtk > 0) out.push({ type: 'combatDamage', attackers: a.combat.attackers });

  // Life lost by any player.
  for (const p of a.players) {
    const old = b.players.find(x => x.id === p.id);
    if (old && p.life < old.life) out.push({ type: 'damage', player: p.id, amount: old.life - p.life, mine: p.id === me });
  }

  if (a.turn !== b.turn) out.push({ type: a.activePlayer === me ? 'myTurn' : 'turn' });
  return out;
}
