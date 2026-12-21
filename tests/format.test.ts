import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatBytes, kindFromName, nameWithoutExtension, extensionOf, formatRelativeDate, kindBadge } from '../src/services/format';

test('byte sizes use decimal units and stay honest at the boundaries', () => {
  assert.equal(formatBytes(0, 'en'), '0 B');
  assert.equal(formatBytes(999, 'en'), '999 B');
  assert.equal(formatBytes(1000, 'en'), '1.0 KB');
  assert.equal(formatBytes(30_200_000, 'en'), '30.2 MB');
  assert.equal(formatBytes(128_000_000_000, 'en'), '128 GB');
});

test('Arabic sizes use Arabic-Indic digits and localised units', () => {
  const out = formatBytes(30_200_000, 'ar');
  assert.match(out, /م\.ب/);
  assert.match(out, /[٠-٩]/);
});

test('kind detection covers the supported matrix and rejects unknown extensions', () => {
  assert.equal(kindFromName('a.PDF'), 'pdf');
  assert.equal(kindFromName('a.docx'), 'docx');
  assert.equal(kindFromName('a.xlsx'), 'xlsx');
  assert.equal(kindFromName('a.jpeg'), 'jpg');
  assert.equal(kindFromName('a.webp'), 'webp');
  assert.equal(kindFromName('a.zip'), 'unknown');
  assert.equal(kindFromName('noextension'), 'unknown');
});

test('name helpers keep dots that are not extensions', () => {
  assert.equal(extensionOf('report.v2.pdf'), 'pdf');
  assert.equal(nameWithoutExtension('report.v2.pdf'), 'report.v2');
  assert.equal(extensionOf('.hidden'), '');
  assert.equal(kindBadge('docx'), 'DOCX');
});

test('relative dates read naturally in both languages', () => {
  const now = new Date('2026-12-21T12:00:00.000Z');
  assert.match(formatRelativeDate('2026-12-21T11:30:00.000Z', 'en', now), /30 minutes ago/);
  assert.match(formatRelativeDate('2026-12-21T09:00:00.000Z', 'en', now), /3 hours ago/);
  assert.match(formatRelativeDate('2026-12-19T12:00:00.000Z', 'en', now), /2 days ago/);
  assert.ok(formatRelativeDate('2026-12-19T12:00:00.000Z', 'ar', now).length > 0);
});
