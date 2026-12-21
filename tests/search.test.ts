import assert from 'node:assert/strict';
import test from 'node:test';
import { matchesQuery, normalizeForSearch } from '../src/services/libraryQuery';
import type { DocumentItem } from '../src/data/types';

const doc = (name: string, kind: DocumentItem['kind'] = 'pdf'): DocumentItem => ({
  id: 'doc-1',
  name,
  kind,
  sizeBytes: 1,
  modifiedAt: '2026-12-21T00:00:00.000Z',
  folderId: null,
  favorite: false,
  lastOpenedAt: null,
  uri: 'file:///sdcard/Download/x.pdf',
});

test('search matches a partial Arabic word anywhere in the name', () => {
  assert.equal(matchesQuery(doc('محاضرات-النظم.pdf'), 'محاضر'), true);
  assert.equal(matchesQuery(doc('محاضرات-النظم.pdf'), 'النظم'), true);
  assert.equal(matchesQuery(doc('محاضرات-النظم.pdf'), 'نظم'), true);
  assert.equal(matchesQuery(doc('تقرير الفصل الرابع.pdf'), 'الفصل'), true);
});

test('search treats the letter forms people type interchangeably as equal', () => {
  // ة and ه, أ and ا, ى and ي, and a word typed with tashkeel all have to find the same file.
  assert.equal(matchesQuery(doc('محاضرة أولى.pdf'), 'محاضره'), true);
  assert.equal(matchesQuery(doc('احمد.pdf'), 'أحمد'), true);
  assert.equal(matchesQuery(doc('مصطفى.pdf'), 'مصطفي'), true);
  assert.equal(matchesQuery(doc('مُحَاضَرَات.pdf'), 'محاضرات'), true);
});

test('search matches Arabic-Indic digits and Latin digits to each other', () => {
  assert.equal(matchesQuery(doc('محاضرة ٢.pdf'), 'محاضرة 2'), true);
  assert.equal(matchesQuery(doc('محاضرة 2.pdf'), 'محاضرة ٢'), true);
  assert.equal(matchesQuery(doc('lecture ٣.pdf'), 'lecture 3'), true);
});

test('search ignores case and matches every word of a multi-word query', () => {
  assert.equal(matchesQuery(doc('Docura Test.pdf'), 'docura'), true);
  assert.equal(matchesQuery(doc('Docura Test.pdf'), 'DOC'), true);
  assert.equal(matchesQuery(doc('Docura Test.pdf'), 'docura test'), true);
  assert.equal(matchesQuery(doc('Docura Test.pdf'), 'docura other'), false);
});

test('search matches the file kind, and an empty query matches everything', () => {
  assert.equal(matchesQuery(doc('notes.txt', 'txt'), 'pdf'), false);
  assert.equal(matchesQuery(doc('notes.pdf'), 'pdf'), true);
  assert.equal(matchesQuery(doc('notes.pdf'), '   '), true);
});

test('normalisation leaves nothing that only looks equal on screen', () => {
  assert.equal(normalizeForSearch('  محَاضَراتـ  '), 'محاضرات');
  assert.equal(normalizeForSearch('٢٠٢٤'), '2024');
});
