import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saveAnnotations, loadAnnotations, clearAnnotations } from '../src/services/annotationPersistence';
import { buildFlattenPlan, pagesWithMarks, shareIntentFor } from '../src/services/flatten';
import type { KeyValueStore } from '../src/services/persist';
import type { Annotation } from '../src/services/annotations';

function fakeStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    kind: 'memory',
    get: (key) => data.get(key) ?? null,
    set: (key, value) => void data.set(key, value),
    remove: (key) => void data.delete(key),
  };
}

const mark = (over: Partial<Annotation> = {}): Annotation => ({
  id: 'a1',
  kind: 'highlight',
  page: 0,
  color: '#FFD60A',
  rects: [{ x: 0.1, y: 0.2, w: 0.3, h: 0.04 }],
  createdAt: '2026-12-21T00:00:00.000Z',
  ...over,
});

test('annotations survive a save and load', () => {
  const store = fakeStore();
  saveAnnotations(store, 'h:abc', [mark()]);
  const loaded = loadAnnotations(store, 'h:abc');
  assert.equal(loaded.length, 1);
  assert.deepEqual(loaded[0]?.rects[0], { x: 0.1, y: 0.2, w: 0.3, h: 0.04 });
});

test('documents keep separate annotation sets', () => {
  const store = fakeStore();
  saveAnnotations(store, 'h:one', [mark()]);
  saveAnnotations(store, 'h:two', [mark({ id: 'b' }), mark({ id: 'c' })]);
  assert.equal(loadAnnotations(store, 'h:one').length, 1);
  assert.equal(loadAnnotations(store, 'h:two').length, 2);
});

test('saving an empty set clears the stored value instead of keeping an empty file', () => {
  const store = fakeStore();
  saveAnnotations(store, 'h:abc', [mark()]);
  saveAnnotations(store, 'h:abc', []);
  assert.equal(store.data.has('docura.annotations.h:abc'), false);
  assert.equal(loadAnnotations(store, 'h:abc').length, 0);
});

test('a missing or corrupt record loads as no annotations', () => {
  const store = fakeStore();
  assert.deepEqual(loadAnnotations(store, 'h:none'), []);
  store.set('docura.annotations.h:bad', '{oops');
  assert.deepEqual(loadAnnotations(store, 'h:bad'), []);
});

test('clearing removes the record', () => {
  const store = fakeStore();
  saveAnnotations(store, 'h:abc', [mark()]);
  clearAnnotations(store, 'h:abc');
  assert.equal(store.data.size, 0);
});

test('the flatten plan emits rects with the right opacity per kind', () => {
  const plan = buildFlattenPlan([mark({ kind: 'highlight' }), mark({ id: 'u', kind: 'underline' })]);
  assert.equal(plan.length, 2);
  const [highlight, underline] = plan;
  assert.equal(highlight?.type, 'rect');
  assert.equal(highlight?.type === 'rect' ? highlight.opacity : null, 0.38);
  assert.equal(underline?.type === 'rect' ? underline.opacity : null, 0.9);
});

test('an underline is drawn as a thin line at the bottom of its rect', () => {
  const plan = buildFlattenPlan([mark({ kind: 'underline', rects: [{ x: 0, y: 0.5, w: 0.5, h: 0.04 }] })]);
  const op = plan[0];
  assert.equal(op?.type, 'rect');
  if (op?.type === 'rect') {
    assert.equal(op.rect.y, 0.54);
    assert.equal(op.rect.h, 0.002);
  }
});

test('ink strokes and notes become their own operations', () => {
  const plan = buildFlattenPlan([
    mark({ kind: 'ink', strokes: [[{ x: 0.1, y: 0.1 }, { x: 0.2, y: 0.2 }]] }),
    mark({ id: 'n', kind: 'note', text: 'راجع دي', rects: [{ x: 0.4, y: 0.4, w: 0.1, h: 0.02 }] }),
  ]);
  assert.equal(plan.filter((op) => op.type === 'stroke').length, 1);
  const text = plan.find((op) => op.type === 'text');
  assert.equal(text?.type === 'text' ? text.text : null, 'راجع دي');
});

test('an empty document asks for no flattening', () => {
  assert.deepEqual(shareIntentFor('a.pdf', []), { flatten: false, pages: [] });
});

test('an annotated document always shares a flattened copy of the marked pages', () => {
  const intent = shareIntentFor('a.pdf', [mark({ page: 2 }), mark({ id: 'b', page: 0 })]);
  assert.deepEqual(intent, { flatten: true, pages: [0, 2] });
});

test('pages with marks are unique and sorted', () => {
  assert.deepEqual(pagesWithMarks([mark({ page: 3 }), mark({ id: 'b', page: 3 }), mark({ id: 'c', page: 1 })]), [1, 3]);
});
