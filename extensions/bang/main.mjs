// BANG! Magic as an extension: Forge plays a Commander game for everyone against everyone, and this deals
// the roles, tells each player what they may know, and ends the game when a side has won.
import { extension, Refusal } from 'socket-forge.js/extension';
import { LIFE, formatProblem } from '@game-night/formats/judge';
import { deal, known, outcome, ROLES, WON } from './src/roles.mjs';

/** Forge's Conspiracy card that makes its owner go first. */
const GOES_FIRST = 'Power Play';
const COMMANDER_LIFE = 40, SHERIFF_BONUS = 20;

/**
 * Tells each player what they know now. A frontend made for this mode reads `data`: the player's role and
 * objective, and the roles they know with each one's seat and its player's id on the board.
 */
async function tell(game) {
  const { roles, over } = game.data;
  const { alive, ids } = game.state;
  await Promise.all(game.seats.filter(s => s.player).map(s => {
    const role = roles[s.seat];
    const list = known(roles, s.seat, alive, !!over).map(k => ({ ...k, ...(ids ? { player: ids[k.seat] } : {}) }));
    const names = list.filter(k => k.seat !== s.seat).map(k => `${game.seats[k.seat].name}: ${ROLES[k.role].name}`).join('\n');
    return game.note({
      id: 'role',
      title: over ? WON[over.side] : `You are the ${ROLES[role].name}`,
      text: `${over ? `You were the ${ROLES[role].name}.` : ROLES[role].objective}${names ? `\n\n${names}` : ''}`,
      data: { role, objective: ROLES[role].objective, roles: list, ...(over ? { side: over.side, won: over.winners.includes(s.seat) } : {}) },
    }, [s.player]);
  }));
}

/** What a game needs besides its roles, which are kept. Also after this program was started again. */
function begin(game) {
  game.state.alive ??= new Set(game.data.roles.map((_, i) => i));
}

async function decide(game, over) {
  await game.keep({ ...game.data, over });
  await tell(game);
  await game.status(WON[over.side], { side: over.side });
}

const forge = await extension({
  checkDeck: (deck, mode, options) => formatProblem(forge, options.format, deck),

  checkLobby(game) {
    if (game.options.deputies === 2 && game.seats.length < 6) throw new Refusal('Two Deputies need six players.');
  },

  async prepareGame(game) {
    const roles = deal(game.seats.length, game.options.deputies);
    game.state = {};
    await game.keep({ roles });
    begin(game);
    await tell(game);
    const sheriff = roles.indexOf('sheriff');
    await game.status(`${game.seats[sheriff].name} is the Sheriff`);
    const life = LIFE[game.options.format] ?? COMMANDER_LIFE;
    return {
      seats: roles.map((_, seat) => (seat === sheriff
        ? { seat, commandCards: [GOES_FIRST], startingLife: life + (game.options['sheriff-bonus'] ? SHERIFF_BONUS : 0) }
        : { seat, startingLife: life })),
    };
  },

  async watchGame(game, board, players) {
    if (!game.data?.roles || game.data.over) return;
    begin(game);
    const first = !game.state.ids;
    game.state.ids = players;
    const before = game.state.alive;
    const now = new Set(players.flatMap((id, seat) => (board.players.some(p => p.id === id && !p.lost) ? [seat] : [])));
    const changed = now.size !== before.size;
    game.state.alive = now;
    if (first || changed) await tell(game);
    if (changed) {
      const over = outcome(game.data.roles, before, now);
      if (over) {
        await decide(game, over);
        if (!board.gameOver) await game.end(over.winners, WON[over.side]);
        return;
      }
    }
    if (board.gameOver) await decide(game, { side: 'player', winners: [...now] });
  },
});
