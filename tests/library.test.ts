import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeForSearch, matchesQuery, filterDocuments, sortDocuments, recentDocuments, duplicateCandidates, countByKind } from '../src/services/libraryQuery';
import type { DocumentItem } from '../src/data/types';

const doc = (over: Partial<DocumentItem>): DocumentItem => ({
  id: 'x',
  name: 'file.pdf',
  kind: 'pdf',
  sizeBytes: 1000,
  modifiedAt: '2026-12-01T10:00:00.000Z',
  folderId: null,
  favorite: false,
  lastOpenedAt: null,
  uri: 'content://x',
  ...over,
});

test('Arabic search ignores diacritics and letter variants', () => {
  assert.equal(normalizeForSearch('مُحَاضَرَات'), 'محاضرات');
  assert.equal(normalizeForSearch('أحمد'), normalizeForSearch('احمد'));
  assert.equal(normalizeForSearch('مصطفى'), normalizeForSearch('مصطفي'));
  assert.equal(normalizeForSearch('مكتبة'), normalizeForSearch('مكتبه'));
});

test('search matches an Arabic file name typed without hamza', () => {
  const d = doc({ name: 'محاضرات تحليل الأنظمة.pdf' });
  assert.equal(matchesQuery(d, 'انظمه'), true);
  assert.equal(matchesQuery(d, 'محاضرات'), true);
  assert.equal(matchesQuery(d, 'مشروع'), false);
});

test('search matches latin names case-insensitively and across multiple tokens', () => {
  const d = doc({ name: 'FAYD Brand Guidelines.pdf' });
  assert.equal(matchesQuery(d, 'fayd brand'), true);
  assert.equal(matchesQuery(d, 'FAYD logo'), false);
});

test('filters compose: kind + favorites + folder', () => {
  const docs = [
    doc({ id: '1', kind: 'pdf', favorite: true, folderId: 'a' }),
    doc({ id: '2', kind: 'docx', favorite: true, folderId: 'a' }),
    doc({ id: '3', kind: 'pdf', favorite: false, folderId: 'b' }),
  ];
  assert.deepEqual(filterDocuments(docs, { kinds: ['pdf'] }).map((d) => d.id), ['1', '3']);
  assert.deepEqual(filterDocuments(docs, { favoritesOnly: true }).map((d) => d.id), ['1', '2']);
  assert.deepEqual(filterDocuments(docs, { folderId: 'a', kinds: ['pdf'] }).map((d) => d.id), ['1']);
});

test('sorting by size and date respects direction', () => {
  const docs = [
    doc({ id: 'small', sizeBytes: 10, modifiedAt: '2026-12-01T00:00:00.000Z' }),
    doc({ id: 'big', sizeBytes: 900, modifiedAt: '2026-12-03T00:00:00.000Z' }),
  ];
  assert.deepEqual(sortDocuments(docs, 'size', 'asc').map((d) => d.id), ['small', 'big']);
  assert.deepEqual(sortDocuments(docs, 'size', 'desc').map((d) => d.id), ['big', 'small']);
  assert.deepEqual(sortDocuments(docs, 'date', 'desc').map((d) => d.id), ['big', 'small']);
});

test('recent shelf prefers last-opened and falls back to modified date', () => {
  const docs = [
    doc({ id: 'never', modifiedAt: '2026-12-05T00:00:00.000Z', lastOpenedAt: null }),
    doc({ id: 'opened', modifiedAt: '2026-11-01T00:00:00.000Z', lastOpenedAt: '2026-12-06T00:00:00.000Z' }),
  ];
  assert.deepEqual(recentDocuments(docs, 2).map((d) => d.id), ['opened', 'never']);
});

test('duplicate detection needs both a matching name and an exact size', () => {
  const docs = [
    doc({ id: 'a', name: 'تقرير.pdf', sizeBytes: 500 }),
    doc({ id: 'b', name: 'تقرير.pdf', sizeBytes: 500 }),
    doc({ id: 'c', name: 'تقرير.pdf', sizeBytes: 501 }),
  ];
  const groups = duplicateCandidates(docs);
  assert.equal(groups.length, 1);
  assert.deepEqual(groups[0]?.map((d) => d.id), ['a', 'b']);
});

test('countByKind aggregates counts and bytes', () => {
  const counts = countByKind([doc({ kind: 'pdf', sizeBytes: 100 }), doc({ kind: 'pdf', sizeBytes: 50 }), doc({ kind: 'docx' })]);
  assert.equal(counts.find((c) => c.kind === 'pdf')?.count, 2);
  assert.equal(counts.find((c) => c.kind === 'pdf')?.bytes, 150);
});
