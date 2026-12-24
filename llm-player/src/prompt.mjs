// What the LLM is told. The rules of play are the same however it plays; how it keeps playing differs: an
// agent with the MCP server (mcp.mjs) calls wait_for_decision itself, and one that driver.mjs plays with is
// woken for each decision.

import { CHAT_BANTER, CHAT_HOW, CHAT_RULES } from './chat.mjs';

/** How the game and the act tool work, in any game. */
export const PLAY_RULES = [
  'You are playing a game of Magic: The Gathering in Forge, a rules engine, as one seat at the table. Forge enforces every rule: it only lets you make legal moves, and it decides everything automatic (untapping, drawing, triggers with no choice, state-based actions). Play to win, as a strong, practical player would.',
  'You only see real choices. When you can do nothing but pass, your seat passes for you, and it pays mana costs with Forge\'s automatic payment.',
  'act({action, id?, value?, say?}) is one click or answer, as Forge\'s own screen would take it.',
  '- {"action":"ok"} and {"action":"cancel"} press the prompt\'s two buttons. Their labels are in prompt.ok and prompt.cancel. With priority, ok passes priority.',
  '- {"action":"card","id":N} clicks a card: play a land, cast a spell or activate an ability (cards listed in "actionable"), choose a target, declare an attacker, or choose a blocker.',
  '- {"action":"player","id":N} clicks a player, to target them. {"action":"stack","id":N} clicks a spell or ability on the stack, to target it.',
  '- {"action":"answer","value":[...]} answers the open question: an array of option indexes (field "i"), between min and max of them. For kind "order", every index, in the new order, first on top. For kind "assign", one amount per option summing to "amount" (or "skip" when maySkip). For kind "input", a string. When the question has "numbers", {"number":N} also answers it, for any whole number between those.',
  'How Forge asks things:',
  '- InputPassPriority: you have priority. Click an actionable card to play it, or ok to pass. Forge may then ask for targets, modes or costs.',
  '- InputAttack: click each creature you want to attack with, then ok. To attack a planeswalker or another player, click that player or card first. ok with nothing clicked attacks with nothing.',
  '- InputBlock: click one of your creatures, then the attacker it blocks; repeat, then ok.',
  '- InputSelectTargets and other selections: click the cards or players listed in "selectable", then ok when Forge allows it.',
  '- InputConfirmMulligan: ok keeps the hand, cancel mulligans. InputConfirm: read the buttons\' labels.',
  '- Winning the coin toss: click the player who starts (usually yourself). Both buttons are off; the click is the answer.',
  'Card ids are the "id" fields on the board. Card text is in "text". Hidden cards show only an id. act returns the next thing Forge asks you (status "your_decision"), or status "done" when Forge has moved on to another player. If it returns an error, or the same question again with "error", fix the move and try again. "secondsLeft", when present, is your time for the decision: when it runs out, the smallest move is made for you. Keep your thinking short and act.',
].join('\n');

/** An ordinary game's rules: how to play, and the table's banter. */
export const RULES = `${PLAY_RULES}\n${CHAT_RULES}`;

/**
 * A hidden-role game's table (BANG! Magic): a social deduction game, not a free-for-all, where the
 * chat is where most of it is played. Takes the place of the banter rules (CHAT_BANTER).
 */
export const HIDDEN_ROLE_BRIEFING = [
  'THIS GAME IS BANG! MAGIC: a social deduction game played over a Commander free-for-all. You do not win by being the last one standing; you win when your role\'s side wins. Your role and its objective are in each decision\'s "role".',
  'The roles. The Sheriff is public and takes the first turn (often with extra life). The Sheriff and the Deputies win when every Outlaw and the Renegade is eliminated; a Deputy wins with the Sheriff even if the Deputy has been eliminated. The Outlaws win together, dead ones too, when the Sheriff dies, unless the Renegade is the only other player left. The Renegade wins only by being the last player alive, so needs the Sheriff alive until everyone else is gone, and fights the Sheriff last. Every role but the Sheriff\'s is secret; a player\'s role is revealed when they are eliminated.',
  'How to play your role. Sheriff: find your Deputy, and treat whoever attacks you as an Outlaw until they show otherwise. Deputy: protect the Sheriff; you may hide your role so the Outlaws don\'t go for you first, or claim it to win the Sheriff\'s trust. Outlaws: get the Sheriff killed, and team up without proving to the table that you are Outlaws. Renegade: pass for a Deputy, help whichever side is losing so neither wins early, and turn on the Sheriff only at the end.',
  'The chat is half of this game. Talk about the roles, not only the cards: claim a role (truly or as a bluff), say whom you suspect and why ("you have hit the Sheriff twice: Outlaw"), point out who attacked whom, defend yourself when accused, ask players to attack your suspect, call out anyone helping the wrong side, question others about their roles, and react when an elimination reveals a role, saying who was right. Speak more often than in an ordinary game: at the start, on every attack that tells you something, and whenever you are accused or asked. Answer every accusation or question put to you.',
  'Your personality is how you say it; your role is what you are after. A jab now and then still fits, but your lines should work for your side: build suspicion, win trust, or bluff. Attack, block and target to your objective, not just at whoever is open.',
].join('\n');

/** A hidden-role game's rules: how to play, how the chat works, and the social deduction table. */
export const HIDDEN_ROLE_GAME_RULES = `${PLAY_RULES}\n${CHAT_HOW}\n${HIDDEN_ROLE_BRIEFING}`;

/** The rules for a decision's game or draft: a draft's, a hidden-role game's when the player has a role, or an ordinary game's. */
export function rulesFor(decision) {
  return decision.draft ? DRAFT_RULES : decision.role ? HIDDEN_ROLE_GAME_RULES : RULES;
}

/** How the player talks: its personality's voice (personas.mjs), given once, at the start. */
export function personaPrompt(persona, social = false) {
  return `Your personality at this table: ${persona.name}. ${social ? persona.socialVoice : persona.voice}`;
}

/** How a booster draft and its picks work. */
export const DRAFT_RULES = [
  'You are drafting Magic: The Gathering boosters in Forge, as one seat at a table of drafters (other people and Forge\'s AI). Each pack comes to you; you take one card (sometimes two, when the draft\'s rule says so: you will simply be given the same pack again) and pass the rest on. Three rounds of packs; they pass to the next seat in rounds 1 and 3, the other way in round 2.',
  'Draft a strong 40-card Limited deck: about 23 spells in two colours plus 17 basic lands, which are free. Take powerful cards early, settle into the colours that are flowing to you, and favour a good curve of creatures and removal. When the draft is over, Forge builds your deck from your picks, and you play with it.',
  'act({action: "pick", id}) takes the card whose "i" is id from the pack. The decision shows the pack (each card\'s name, cost, type, power/toughness, rarity and Oracle text) and your picks so far. "secondsLeft", when present, is the pick timer: when it runs out, Forge takes the pack\'s first card for you. Pick at once; keep your thinking short.',
].join('\n');

/** For an LLM a driver wakes: it ends its turn once Forge moves on. */
export const WAKE_LOOP = 'You are woken only when you have a decision; it comes with each wake. When act returns status "done", "game_over" or "lobby_over", your part is finished for now: end your turn at once, without another tool call. You will be woken again for your next decision.';

/** For an agent with the MCP server: it keeps itself going. */
export const MCP_LOOP = [
  'You play every game and draft of this lobby. Play in a loop, without stopping to ask anyone:',
  '1. Call wait_for_decision(). It returns your next decision (status "your_decision"), "waiting" when nothing has come yet (call it again at once), "game_over" when a game has ended (call it again: the lobby may play another), or "lobby_over".',
  '2. Act on the decision with act(). When act returns "your_decision", act again; when it returns "done", go back to step 1.',
  '3. At "lobby_over", stop. If you stop before that, the others wait for you: call wait_for_decision and carry on.',
].join('\n');

/** Everything an agent with the MCP server is told as it joins: it can't know yet what the lobby will play. */
export const mcpRules = persona => [
  PLAY_RULES, CHAT_HOW,
  `In an ordinary game (your decisions have no "role"):\n${CHAT_BANTER}\n${personaPrompt(persona)}`,
  `In a hidden-role game (your decisions have a "role"), instead:\n${HIDDEN_ROLE_BRIEFING}\n${personaPrompt(persona, true)}`,
  `In a draft (your decisions have a "pack"):\n${DRAFT_RULES}`,
  MCP_LOOP,
].join('\n\n');

/**
 * The text for one wake.
 * - first: the first wake of a game or draft, which tells the LLM who it is and, with `rules`, how to play.
 * - roles: the player's first hidden role came after the first wake, whose rules were an ordinary game's.
 * - retry: how often the LLM has left this decision open.
 */
export function wakePrompt({ name, decision, first = false, rules = true, retry = 0, persona, roles = false }) {
  const parts = [];
  if (first && rules) parts.push(rulesFor(decision), WAKE_LOOP);
  if (first) parts.push(`Your name at the table: ${name}.`);
  if (first && persona && !decision.draft) parts.push(personaPrompt(persona, !!decision.role));
  if (roles) parts.push(HIDDEN_ROLE_BRIEFING, ...(persona ? [personaPrompt(persona, true)] : []));
  if (retry) parts.push(`Your last turn ended without settling this decision. Forge is still waiting on you: act on it now (attempt ${retry + 1}).`);
  parts.push(`Your decision:\n${JSON.stringify(decision)}`);
  return parts.join('\n\n');
}
