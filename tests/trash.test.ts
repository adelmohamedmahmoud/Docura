import assert from 'node:assert/strict';
import test from 'node:test';
import { activeDocuments, trashedDocuments, trashStamp } from '../src/services/trash';

type Doc = { id: string; deletedAt?: string | null };

const docs: Doc[] = [
  { id: 'a' },
  { id: 'b', deletedAt: '2026-12-21T10:00:00.000Z' },
  { id: 'c', deletedAt: null },
  { id: 'd', deletedAt: '2026-12-21T12:00:00.000Z' },
];

test('a deleted document leaves the library but is not lost', () => {
  assert.deepEqual(activeDocuments(docs).map((doc) => doc.id), ['a', 'c']);
  assert.deepEqual(trashedDocuments(docs).map((doc) => doc.id), ['d', 'b']);
});

test('the trash lists the most recently deleted first', () => {
  const order = trashedDocuments(docs).map((doc) => doc.deletedAt);
  assert.deepEqual(order, ['2026-12-21T12:00:00.000Z', '2026-12-21T10:00:00.000Z']);
});

test('a restored document returns to the library', () => {
  const restored = docs.map((doc) => (doc.id === 'b' ? { ...doc, deletedAt: null } : doc));
  assert.deepEqual(activeDocuments(restored).map((doc) => doc.id), ['a', 'b', 'c']);
  assert.deepEqual(trashedDocuments(restored).map((doc) => doc.id), ['d']);
});

test('an empty library and an empty trash are both empty lists', () => {
  assert.deepEqual(activeDocuments([]), []);
  assert.deepEqual(trashedDocuments([]), []);
});

test('a delete records a timestamp that orders the trash', () => {
  const stamp = trashStamp(new Date('2026-12-21T09:30:00.000Z'));
  assert.equal(stamp, '2026-12-21T09:30:00.000Z');
});
