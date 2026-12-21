import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  eraseMarks,
  splitStroke,
  hitsMark,
  serialiseAnnotations,
  deserialiseAnnotations,
  commit,
  undo,
  emptyHistory,
  type Annotation,
} from '../src/services/annotations';

let counter = 0;
const ids = () => `an-new-${(counter += 1)}`;

const ink = (stroke: Array<{ x: number; y: number }>, size = 0.006): Annotation => ({
  id: 'ink-1',
  kind: 'ink',
  page: 0,
  color: '#0A84FF',
  rects: [],
  strokes: [stroke],
  size,
  createdAt: '2026-12-21T00:00:00.000Z',
});

const highlight = (): Annotation => ({
  id: 'hl-1',
  kind: 'highlight',
  page: 0,
  color: '#FFD60A',
  rects: [{ x: 0.1, y: 0.2, w: 0.4, h: 0.03 }],
  createdAt: '2026-12-21T00:00:00.000Z',
});

test('tapping a highlight with the eraser removes the whole mark', () => {
  const { next, changed } = eraseMarks([highlight()], [{ x: 0.2, y: 0.21 }], 0.012, ids);
  assert.equal(changed, 1);
  assert.equal(next.length, 0);
});

test('a tap far from any mark changes nothing', () => {
  const { next, changed } = eraseMarks([highlight()], [{ x: 0.9, y: 0.9 }], 0.012, ids);
  assert.equal(changed, 0);
  assert.equal(next.length, 1);
});

test('erasing mid-stroke splits the stroke and keeps both ends', () => {
  const stroke = [
    { x: 0.1, y: 0.5 },
    { x: 0.2, y: 0.5 },
    { x: 0.3, y: 0.5 },
    { x: 0.4, y: 0.5 },
    { x: 0.5, y: 0.5 },
  ];
  const { next, changed } = eraseMarks([ink(stroke)], [{ x: 0.3, y: 0.5 }], 0.03, ids);
  assert.equal(changed, 1);
  assert.equal(next.length, 2);

  const left = next[0]?.strokes?.[0] ?? [];
  const right = next[1]?.strokes?.[0] ?? [];
  assert.equal(left[0]?.x, 0.1);
  assert.ok((left[left.length - 1]?.x ?? 1) < 0.3);
  assert.ok((right[0]?.x ?? 0) > 0.3);
  assert.equal(right[right.length - 1]?.x, 0.5);
  assert.equal(next[0]?.size, 0.006);
});

test('splitting a stroke twice yields three pieces', () => {
  const stroke = Array.from({ length: 9 }, (_, i) => ({ x: 0.1 + i * 0.1, y: 0.5 }));
  const pieces = splitStroke(stroke, [{ x: 0.3, y: 0.5 }, { x: 0.6, y: 0.5 }], 0.01);
  assert.equal(pieces.length, 3);
});

test('erasing where the eraser does not touch ink leaves it intact', () => {
  const stroke = [{ x: 0.1, y: 0.5 }, { x: 0.2, y: 0.5 }];
  const { next, changed } = eraseMarks([ink(stroke)], [{ x: 0.8, y: 0.1 }], 0.01, ids);
  assert.equal(changed, 0);
  assert.equal(next[0]?.strokes?.[0]?.length, 2);
});

test('one erase is one history step and undo restores the original stroke', () => {
  const stroke = [
    { x: 0.1, y: 0.5 },
    { x: 0.2, y: 0.5 },
    { x: 0.3, y: 0.5 },
    { x: 0.4, y: 0.5 },
  ];
  let history = commit(emptyHistory(), [ink(stroke)]);

  const { next, changed } = eraseMarks(history.present, [{ x: 0.25, y: 0.5 }], 0.03, ids);
  assert.equal(changed, 1);
  history = commit(history, next);
  assert.equal(history.present.length, 2);

  history = undo(history);
  assert.equal(history.present.length, 1);
  assert.equal(history.present[0]?.strokes?.[0]?.length, 4);
});

test('the pen size survives serialisation', () => {
  const raw = serialiseAnnotations('h:abc', [ink([{ x: 0.1, y: 0.1 }, { x: 0.2, y: 0.2 }], 0.011)]);
  const parsed = deserialiseAnnotations(raw);
  assert.equal(parsed?.annotations[0]?.size, 0.011);
});

test('hit testing follows the segment, not just the vertices', () => {
  const annotation = ink([{ x: 0.1, y: 0.5 }, { x: 0.9, y: 0.5 }]);
  assert.equal(hitsMark(annotation, { x: 0.5, y: 0.5 }, 0.01), true);
  assert.equal(hitsMark(annotation, { x: 0.5, y: 0.7 }, 0.01), false);
});
