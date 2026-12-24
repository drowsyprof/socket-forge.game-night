import { test } from 'node:test';
import assert from 'node:assert/strict';
import { editionPrintings, scriptName, printingIndex, forgePrinting, nameKey } from '../src/tileArtEditor/forgePrintings.js';

const UNH = `[metadata]
Code=UNH
Name=Unhinged
ScryfallCode=UNH

[cards]
1 U Atinlay Igpay @Evkay Alkerway
48 R Aesthetic Consultation @David "Help Me" Martin
128 U Fire // Ice @David Martin & Franz Vohwinkel

[tokens]
1 Goblin Token
`;

test('an edition lists its codes and the front faces of its cards, not its tokens', () => {
  const e = editionPrintings(UNH);
  assert.deepEqual(e.codes, ['UNH']);
  assert.deepEqual(e.names.sort(), ['aesthetic consultation', 'atinlay igpay', 'fire']);
});

test('lines that are not card lines are skipped', () => {
  const e = editionPrintings('[metadata]\nCode=MPS\n[other]\nArcbound Ravager|MPS_KLD\nInzerva\n[cards]\n1 M Duplicant\n');
  assert.deepEqual(e.names, ['duplicant']);
});

test("a script's name is its first Name line", () => {
  assert.equal(scriptName('Name:Fire\nManaCost:1 R\nALTERNATE\nName:Ice\n'), 'fire');
  assert.equal(scriptName('ManaCost:1\n'), null);
});

test("an edition's Code2 and Alias find it too, as in Forge", () => {
  const e = editionPrintings('[metadata]\nCode=CFX\nCode2=CFX\nAlias=CON\nScryfallCode=CON\n[cards]\n1 M Nicol Bolas, Planeswalker @Chris Rahn\n');
  assert.deepEqual(e.codes.sort(), ['CFX', 'CON']);
  const index = printingIndex([e], ['nicol bolas, planeswalker']);
  assert.equal(forgePrinting(index, 'Nicol Bolas, Planeswalker|CON'), 'printing');
});

test('a printing counts when the edition prints it and Forge has its script', () => {
  const index = printingIndex([editionPrintings(UNH)], ['atinlay igpay', 'fire']);
  assert.equal(forgePrinting(index, 'Atinlay Igpay|UNH'), 'printing');
  assert.equal(forgePrinting(index, 'Fire|unh'), 'printing');
  assert.equal(forgePrinting(index, 'Aesthetic Consultation|UNH'), 'none'); // no script: the server can't show it
  assert.equal(forgePrinting(index, 'Atinlay Igpay|LEA'), 'other'); // Forge falls back to another printing
  assert.equal(forgePrinting(index, 'Atinlay Igpay'), 'other');
});

test('names compare by front face, ignoring case', () => {
  assert.equal(nameKey('Fire // Ice'), 'fire');
});
