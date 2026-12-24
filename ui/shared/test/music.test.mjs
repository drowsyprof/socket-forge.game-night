import test from 'node:test';
import assert from 'node:assert/strict';
import { musicVolume, nextTrack, wantedTracks } from '../src/app/music.js';

test('the music goes round its tracks; one track repeats', () => {
  assert.equal(nextTrack(['a', 'b', 'c'], 0), 1);
  assert.equal(nextTrack(['a', 'b', 'c'], 2), 0);
  assert.equal(nextTrack(['a'], 0), 0);
  assert.equal(nextTrack([], 0), -1);
});

test("the game's music plays only on the match screen", () => {
  const state = { board: {} }, scene = { tracks: ['/music?name=match/match1'] };
  assert.deepEqual(wantedTracks({ screen: 'match', state, scene }), ['/music?name=match/match1']);
  assert.deepEqual(wantedTracks({ screen: 'menu', state, scene }), []);
  assert.deepEqual(wantedTracks({ screen: 'match', state: null, scene }), []);
});

test('the music volume is its own setting, 0 to 1', () => {
  assert.equal(musicVolume({}), 0.4);
  assert.equal(musicVolume({ musicVolume: 0 }), 0);
  assert.equal(musicVolume({ musicVolume: 2 }), 1);
  assert.equal(musicVolume({ musicVolume: 'x' }), 0.4);
});
