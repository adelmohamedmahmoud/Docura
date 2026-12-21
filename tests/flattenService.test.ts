import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flattenReadiness } from '../src/services/flatten';
import type { Annotation } from '../src/services/annotations';

const mark = (over: Partial<Annotation>): Annotation =>
  ({
    id: 'a1',
    docKey: 'doc',
    page: 0,
    kind: 'highlight',
    color: '#FFCC00',
    rects: [{ x: 0.1, y: 0.1, w: 0.2, h: 0.02 }],
    createdAt: '2026-12-20T10:00:00.000Z',
    ...over,
  }) as Annotation;

test('nothing to flatten is refused with a clear reason', () => {
  const result = flattenReadiness([], true);
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.equal(result.reason, 'no-annotations');
});

test('no engine in this build is refused rather than silently doing nothing', () => {
  const result = flattenReadiness([mark({})], false);
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.equal(result.reason, 'no-engine');
});

test('a plain highlight flattens with no warnings', () => {
  const result = flattenReadiness([mark({})], true);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.warnings.length, 0);
  assert.ok(result.opCount >= 1);
});

test('an Arabic note warns, because the burner would garble it', () => {
  const result = flattenReadiness([mark({ kind: 'note', text: 'مراجعة نهائية' })], true);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.warnings, ['arabic-note']);
});

test('a Latin note does not warn', () => {
  const result = flattenReadiness([mark({ kind: 'note', text: 'check totals' })], true);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.warnings.length, 0);
});

test('a signature is flagged as burned at a fixed size', () => {
  const result = flattenReadiness(
    [mark({ kind: 'signature', strokes: [[{ x: 0.2, y: 0.4 }, { x: 0.3, y: 0.45 }]] })],
    true,
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.warnings, ['signature-fixed']);
});
