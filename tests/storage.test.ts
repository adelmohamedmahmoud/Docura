import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summariseStorage, usageRatio } from '../src/services/storageStats';
import type { DocumentItem } from '../src/data/types';

const doc = (over: Partial<DocumentItem>): DocumentItem => ({
  id: Math.random().toString(36),
  name: 'f.pdf',
  kind: 'pdf',
  sizeBytes: 100,
  modifiedAt: '2026-12-01T00:00:00.000Z',
  folderId: null,
  favorite: false,
  lastOpenedAt: null,
  uri: 'content://x',
  ...over,
});

test('storage summary totals bytes, counts documents and finds the largest', () => {
  const docs = [doc({ kind: 'pdf', sizeBytes: 300 }), doc({ kind: 'png', sizeBytes: 900 }), doc({ kind: 'docx', sizeBytes: 100 })];
  const summary = summariseStorage(docs);
  assert.equal(summary.totalBytes, 1300);
  assert.equal(summary.documentCount, 3);
  assert.equal(summary.largest?.sizeBytes, 900);
  assert.equal(summary.byGroup.find((g) => g.group === 'image')?.bytes, 900);
});

test('an empty library summarises to zeroes, not NaN', () => {
  const summary = summariseStorage([]);
  assert.equal(summary.totalBytes, 0);
  assert.equal(summary.largest, null);
  assert.equal(summary.byGroup.length, 6);
});

test('usage ratio is clamped and survives a zero capacity', () => {
  assert.equal(usageRatio(50, 0), 0);
  assert.equal(usageRatio(50, 100), 0.5);
  assert.equal(usageRatio(200, 100), 1);
  assert.equal(usageRatio(-5, 100), 0);
});
