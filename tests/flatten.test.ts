import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildFlattenPlan,
  downloadName,
  flattenReadiness,
  pagesWithMarks,
  shareIntentFor,
} from '../src/services/flatten';
import type { Annotation } from '../src/services/annotations';

const highlight: Annotation = {
  id: 'a1',
  kind: 'highlight',
  page: 0,
  color: '#FFD60A',
  rects: [{ x: 0.1, y: 0.2, w: 0.5, h: 0.02 }],
  createdAt: '2026-12-21T00:00:00.000Z',
};

const ink: Annotation = {
  id: 'a2',
  kind: 'ink',
  page: 1,
  color: '#0A84FF',
  rects: [],
  size: 0.011,
  strokes: [
    [
      { x: 0.1, y: 0.1 },
      { x: 0.2, y: 0.2 },
    ],
  ],
  createdAt: '2026-12-21T00:01:00.000Z',
};

test('a highlight becomes one rect op with the highlight opacity', () => {
  const ops = buildFlattenPlan([highlight]);
  assert.equal(ops.length, 1);
  const op = ops[0]!;
  assert.equal(op.type, 'rect');
  assert.equal(op.page, 0);
  assert.equal((op as { opacity: number }).opacity, 0.38);
});

test('an ink annotation becomes a stroke op, not rects', () => {
  const ops = buildFlattenPlan([ink]);
  assert.equal(ops.length, 1);
  assert.equal(ops[0]!.type, 'stroke');
  assert.equal(ops[0]!.page, 1);
});

test('ops are ordered by page regardless of insertion order', () => {
  const ops = buildFlattenPlan([ink, highlight]);
  assert.deepEqual(
    ops.map((op) => op.page),
    [0, 1],
  );
});

test('the marked pages are the distinct pages that carry marks', () => {
  assert.deepEqual(pagesWithMarks([highlight, ink, highlight]), [0, 1]);
  assert.deepEqual(pagesWithMarks([]), []);
});

test('sharing without marks keeps the original file', () => {
  assert.deepEqual(shareIntentFor('doc.pdf', []), { flatten: false, pages: [] });
  assert.deepEqual(shareIntentFor('doc.pdf', [highlight]), { flatten: true, pages: [0] });
});

test('flattening needs the engine and at least one mark', () => {
  assert.equal(flattenReadiness([], true).ok, false);
  assert.equal(flattenReadiness([highlight], false).ok, false);
  assert.equal(flattenReadiness([highlight], true).ok, true);
});

test('download names keep the document name and mark the annotated copy', () => {
  assert.equal(downloadName('FAYD Brand Guidelines.pdf', false), 'FAYD Brand Guidelines.pdf');
  assert.equal(downloadName('FAYD Brand Guidelines.pdf', true), 'FAYD Brand Guidelines (marked).pdf');
});

test('download names strip path separators and fall back to a name', () => {
  assert.equal(downloadName('a/b:c*.pdf', false), 'a b c.pdf');
  assert.equal(downloadName('   ', false), 'DOCURA.pdf');
});
