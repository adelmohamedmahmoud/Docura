import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveGlass, MIN_BLUR_API } from '../src/design/glass';

const capable = { apiLevel: 34, reduceTransparency: false, batterySaver: false, reduceMotion: false };

test('Standard mode never blurs', () => {
  const glass = resolveGlass('standard', capable);
  assert.equal(glass.blurEnabled, false);
  assert.equal(glass.tintOpacity, 0.96);
});

test('Liquid Glass blurs on a capable device', () => {
  const glass = resolveGlass('liquid', capable);
  assert.equal(glass.blurEnabled, true);
  assert.ok(glass.blurRadius > 0);
  assert.ok(glass.saturation > 1);
});

test('Adaptive refuses blur below the RenderEffect API level', () => {
  const glass = resolveGlass('adaptive', { ...capable, apiLevel: MIN_BLUR_API - 1 });
  assert.equal(glass.blurEnabled, false);
  assert.match(glass.reason, /below API/);
});

test('Adaptive blurs on a capable device', () => {
  assert.equal(resolveGlass('adaptive', capable).blurEnabled, true);
});

test('reduce-transparency wins over every mode', () => {
  for (const mode of ['liquid', 'adaptive'] as const) {
    const glass = resolveGlass(mode, { ...capable, reduceTransparency: true });
    assert.equal(glass.blurEnabled, false);
    assert.match(glass.reason, /Reduce transparency/);
  }
});

test('battery saver pauses blur but keeps the luminous edge in Liquid mode', () => {
  const glass = resolveGlass('liquid', { ...capable, batterySaver: true });
  assert.equal(glass.blurEnabled, false);
  assert.ok(glass.borderOpacity > 0);
  assert.match(glass.reason, /Battery saver/);
});
