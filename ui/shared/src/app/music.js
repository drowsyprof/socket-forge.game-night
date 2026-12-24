// The music of a game: the tracks the player chose (game/scene.js), played in order and then again. One
// track repeats. The volume is the menu's Music slider (settings.musicVolume).
import { store } from '../store.js';

/** The music volume from the settings, 0 to 1. */
export function musicVolume(settings) {
  const v = Number(settings?.musicVolume ?? 0.4);
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.4;
}

/** The track to play after track i, around again; -1 for none. */
export function nextTrack(tracks, i) {
  return tracks?.length ? (i + 1) % tracks.length : -1;
}

/** The tracks to play now: the game's, while a game is on the match screen. */
export function wantedTracks(s) {
  return s.screen === 'match' && s.state ? s.scene.tracks : [];
}

let el = null;
let playing = [];
let index = 0;
let blocked = false;

function audio() {
  if (!el && typeof Audio !== 'undefined') {
    el = new Audio();
    el.addEventListener('ended', () => { index = nextTrack(playing, index); play(); });
  }
  return el;
}

function play() {
  const a = audio();
  if (!a || index < 0 || !playing.length) return;
  const v = musicVolume(store.settings);
  a.volume = v;
  if (!a.src.endsWith(playing[index])) a.src = playing[index];
  a.loop = playing.length === 1;
  if (!v) { a.pause(); return; }
  // A browser plays only after a click or key press; then it tries again.
  a.play().then(() => { blocked = false; }, () => { blocked = true; });
}

function stop() {
  playing = [];
  if (el) { el.pause(); el.removeAttribute('src'); el.load(); }
}

/** Plays the game's music as the game state and the volume change. */
export function startMusic(watch) {
  watch(() => wantedTracks(store).join('\n'), joined => {
    const tracks = joined ? joined.split('\n') : [];
    if (tracks.join('\n') === playing.join('\n')) return;
    if (!tracks.length) { stop(); return; }
    playing = tracks;
    index = 0;
    play();
  }, { immediate: true });
  watch(() => musicVolume(store.settings), v => {
    if (!el || !playing.length) return;
    el.volume = v;
    if (!v) el.pause();
    else if (el.paused) play();
  });
  const retry = () => { if (blocked && playing.length) play(); };
  window.addEventListener('pointerdown', retry);
  window.addEventListener('keydown', retry);
}

/** What is playing, for scripted testing (window.__gn in development builds). */
export function musicState() {
  return { tracks: [...playing], index, src: el?.src ?? null, paused: el?.paused ?? true, volume: el?.volume ?? null, loop: el?.loop ?? false, time: el?.currentTime ?? 0, blocked };
}
