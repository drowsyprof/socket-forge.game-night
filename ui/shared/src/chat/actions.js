// The lobby's chat: the lines as they come, and saying one.
import { store } from '../store.js';
import { attempt, on } from '../connection.js';
import { chatText, mergeChat } from './chat.js';

on('chat', m => { store.chat = mergeChat(store.chat, [m]); });

/** Says a line to everyone in the lobby. Returns whether there was anything to say. */
export function sendChat(text) {
  const line = chatText(text);
  if (line) attempt('chat', { text: line });
  return !!line;
}
