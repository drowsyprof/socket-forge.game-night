import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseUi, uiAt, uiHref, deviceUi, UI_KEY } from '../src/app/uiMode.js';

test('a phone gets the mobile UI; a tablet, a laptop and the desktop app get the main one', () => {
  assert.equal(chooseUi({ coarse: true, shortSide: 390 }), 'mobile');
  assert.equal(chooseUi({ coarse: true, shortSide: 820 }), 'main', 'a tablet');
  assert.equal(chooseUi({ coarse: false, shortSide: 390 }), 'main', 'a narrow window with a mouse');
  assert.equal(chooseUi({ coarse: true, shortSide: 390, desktopApp: true }), 'main');
  assert.equal(chooseUi(), 'main');
});

test("the player's own choice wins over the device", () => {
  assert.equal(chooseUi({ stored: 'main', coarse: true, shortSide: 390 }), 'main');
  assert.equal(chooseUi({ stored: 'controller' }), 'controller');
  assert.equal(chooseUi({ stored: 'nonsense', coarse: true, shortSide: 390 }), 'mobile', 'unknown values are ignored');
});

test('another UI is at its own path, and gets what the address asks for', () => {
  assert.equal(uiHref('http://192.168.1.20:7171/?lobby=7K3F-Q2ZM', 'mobile'), 'http://192.168.1.20:7171/mobile/?lobby=7K3F-Q2ZM');
  assert.equal(uiHref('http://192.168.1.20:7171/mobile/#lobby', 'main'), 'http://192.168.1.20:7171/#lobby');
});

test('the browser is read for the choice', () => {
  const win = (stored, coarse, w, h, extra = {}) => ({
    localStorage: { getItem: k => (k === UI_KEY ? stored : null) }, matchMedia: () => ({ matches: coarse }), screen: { width: w, height: h }, ...extra,
  });
  assert.equal(deviceUi(win(null, true, 390, 844)), 'mobile');
  assert.equal(deviceUi(win(null, true, 844, 390)), 'mobile', 'held sideways');
  assert.equal(deviceUi(win('main', true, 390, 844)), 'main');
  assert.equal(deviceUi(win(null, true, 390, 844, { gameNight: {} })), 'main');
  assert.equal(deviceUi({}), 'main', 'no browser features');
});

test('a path belongs to the UI it is under, and to the main one otherwise', () => {
  assert.equal(uiAt('/controller/'), 'controller');
  assert.equal(uiAt('/mobile/index.html'), 'mobile');
  assert.equal(uiAt('/'), 'main');
});
