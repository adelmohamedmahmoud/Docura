import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normaliseHex,
  hexToRgb,
  rgbToHex,
  rgbToHsv,
  hsvToRgb,
  hsvToHex,
  hexToHsv,
  contrastOn,
  addRecentColour,
} from '../src/services/color';

test('hex input is accepted in the shapes people actually type', () => {
  assert.equal(normaliseHex('#abc'), '#AABBCC');
  assert.equal(normaliseHex('abc'), '#AABBCC');
  assert.equal(normaliseHex('  #A1b2C3 '), '#A1B2C3');
  assert.equal(normaliseHex('#FFFFFF'), '#FFFFFF');
});

test('invalid hex is rejected instead of stored', () => {
  assert.equal(normaliseHex('#12'), null);
  assert.equal(normaliseHex('#12345'), null);
  assert.equal(normaliseHex('ggg'), null);
  assert.equal(normaliseHex(''), null);
  assert.equal(normaliseHex('#1234567'), null);
});

test('rgb and hex round-trip', () => {
  assert.deepEqual(hexToRgb('#FF8800'), { r: 255, g: 136, b: 0 });
  assert.equal(rgbToHex({ r: 255, g: 136, b: 0 }), '#FF8800');
  assert.equal(rgbToHex({ r: 300, g: -5, b: 128 }), '#FF0080');
});

test('a custom colour round-trips through HSV without drifting', () => {
  for (const hex of ['#7A3E9D', '#12B886', '#FFD60A', '#0A84FF', '#000000', '#FFFFFF']) {
    const hsv = hexToHsv(hex);
    assert.ok(hsv);
    assert.equal(hsvToHex(hsv), hex);
  }
});

test('pure red, green and blue land on the right hue', () => {
  assert.equal(Math.round(rgbToHsv({ r: 255, g: 0, b: 0 }).h), 0);
  assert.equal(Math.round(rgbToHsv({ r: 0, g: 255, b: 0 }).h), 120);
  assert.equal(Math.round(rgbToHsv({ r: 0, g: 0, b: 255 }).h), 240);
});

test('hue wraps around instead of producing an invalid colour', () => {
  assert.equal(hsvToHex({ h: 400, s: 1, v: 1 }), hsvToHex({ h: 40, s: 1, v: 1 }));
  assert.equal(hsvToHex({ h: -20, s: 1, v: 1 }), hsvToHex({ h: 340, s: 1, v: 1 }));
  assert.equal(hsvToHex({ h: 0, s: 0, v: 0 }), '#000000');
  assert.equal(hsvToHex({ h: 0, s: 0, v: 1 }), '#FFFFFF');
});

test('contrast picks a readable check colour on light and dark swatches', () => {
  assert.equal(contrastOn('#FFFFFF'), '#1D1D1F');
  assert.equal(contrastOn('#FFD60A'), '#1D1D1F');
  assert.equal(contrastOn('#0A84FF'), '#FFFFFF');
  assert.equal(contrastOn('#000000'), '#FFFFFF');
});

test('recent colours are newest first, deduplicated and capped', () => {
  let recent: string[] = [];
  recent = addRecentColour(recent, '#ff0000');
  recent = addRecentColour(recent, '#00ff00');
  recent = addRecentColour(recent, '#FF0000');
  assert.deepEqual(recent, ['#FF0000', '#00FF00']);

  for (let i = 0; i < 12; i += 1) recent = addRecentColour(recent, `#0000${i.toString(16).padStart(2, '0')}`);
  assert.equal(recent.length, 8);
});

test('an invalid colour never enters the recent list', () => {
  assert.deepEqual(addRecentColour(['#123456'], 'nope'), ['#123456']);
});
