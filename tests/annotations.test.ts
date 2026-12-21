import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  rectFromDrag,
  isMeaningfulRect,
  documentIdentity,
  annotationsForPage,
  commit,
  undo,
  redo,
  canUndo,
  canRedo,
  emptyHistory,
  serialiseAnnotations,
  deserialiseAnnotations,
  type Annotation,
} from '../src/services/annotations';

const note = (id: string, page = 0): Annotation => ({
  id,
  kind: 'highlight',
  page,
  color: '#FFD60A',
  rects: [{ x: 0.1, y: 0.2, w: 0.3, h: 0.05 }],
  createdAt: '2026-12-21T00:00:00.000Z',
});

test('a drag in any direction produces a positive rect inside the page', () => {
  assert.deepEqual(rectFromDrag({ x: 0.6, y: 0.4 }, { x: 0.2, y: 0.1 }), { x: 0.2, y: 0.1, w: 0.4, h: 0.3 });
});

test('drags beyond the page are clamped, not wrapped', () => {
  const rect = rectFromDrag({ x: -0.5, y: -0.2 }, { x: 1.4, y: 1.6 });
  assert.deepEqual(rect, { x: 0, y: 0, w: 1, h: 1 });
});

test('a tap is not a highlight', () => {
  assert.equal(isMeaningfulRect(rectFromDrag({ x: 0.5, y: 0.5 }, { x: 0.501, y: 0.501 })), false);
  assert.equal(isMeaningfulRect(rectFromDrag({ x: 0.5, y: 0.5 }, { x: 0.6, y: 0.56 })), true);
});

test('document identity prefers a content hash and survives a move', () => {
  assert.equal(documentIdentity({ contentHash: 'abc', sizeBytes: 10, name: 'a.pdf' }), 'h:abc');
  const before = documentIdentity({ sizeBytes: 10, name: 'a.pdf' });
  const after = documentIdentity({ sizeBytes: 10, name: 'a.pdf' });
  assert.equal(before, after);
});

test('annotations are filtered per page', () => {
  const list = [note('a', 0), note('b', 1), note('c', 1)];
  assert.deepEqual(annotationsForPage(list, 1).map((a) => a.id), ['b', 'c']);
});

test('undo and redo walk the history without losing steps', () => {
  let history = emptyHistory();
  history = commit(history, [note('a')]);
  history = commit(history, [note('a'), note('b')]);
  assert.equal(history.present.length, 2);
  assert.equal(canUndo(history), true);

  history = undo(history);
  assert.deepEqual(history.present.map((a) => a.id), ['a']);
  assert.equal(canRedo(history), true);

  history = redo(history);
  assert.deepEqual(history.present.map((a) => a.id), ['a', 'b']);
  assert.equal(canRedo(history), false);
});

test('undo on an empty history is a no-op', () => {
  const history = emptyHistory();
  assert.equal(undo(history), history);
});

test('a new action after undo drops the redo branch', () => {
  let history = commit(emptyHistory(), [note('a')]);
  history = commit(history, [note('a'), note('b')]);
  history = undo(history);
  history = commit(history, [note('a'), note('c')]);
  assert.equal(canRedo(history), false);
  assert.deepEqual(history.present.map((a) => a.id), ['a', 'c']);
});

test('annotations round-trip through their stored form', () => {
  const raw = serialiseAnnotations('h:abc', [note('a')]);
  const parsed = deserialiseAnnotations(raw);
  assert.equal(parsed?.docKey, 'h:abc');
  assert.equal(parsed?.annotations[0]?.id, 'a');
});

test('corrupt stored annotations are rejected instead of crashing', () => {
  assert.equal(deserialiseAnnotations('not json'), null);
  assert.equal(deserialiseAnnotations('{"version":2,"docKey":"x","annotations":[]}'), null);
});
