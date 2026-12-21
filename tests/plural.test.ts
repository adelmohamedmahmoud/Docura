import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countLabel, documentCountLabel } from '../src/i18n/plural';

const plain = (value: number) => String(value);

test('english singular and plural', () => {
  assert.equal(countLabel('en', 1, plain), '1 item');
  assert.equal(countLabel('en', 0, plain), '0 items');
  assert.equal(countLabel('en', 12, plain), '12 items');
});

test('arabic one and two are words, not digits', () => {
  assert.equal(countLabel('ar', 1, plain), 'عنصر واحد');
  assert.equal(countLabel('ar', 2, plain), 'عنصرين');
});

test('arabic 3-10 use the plural and 11+ the singular accusative', () => {
  assert.equal(countLabel('ar', 3, plain), '3 عناصر');
  assert.equal(countLabel('ar', 10, plain), '10 عناصر');
  assert.equal(countLabel('ar', 11, plain), '11 عنصراً');
  assert.equal(countLabel('ar', 240, plain), '240 عنصراً');
});

test('the number goes through the caller formatter, so arabic gets arabic-indic digits', () => {
  const digits = '٠١٢٣٤٥٦٧٨٩';
  const arabicIndic = (value: number) =>
    String(value).replace(/\d/g, (d) => digits[Number(d)] as string);
  assert.equal(countLabel('ar', 3, arabicIndic), '٣ عناصر');
  // English routes the count through the same formatter, so it prints whatever the formatter
  // prints; in the app that formatter is en-US and the digits stay Latin.
  assert.equal(countLabel('en', 3, arabicIndic), '٣ items');
  assert.equal(countLabel('en', 3, plain), '3 items');
});

test('zero arabic reads as no items, which the empty state replaces anyway', () => {
  assert.equal(countLabel('ar', 0, plain), 'لا عناصر');
});

test('document counts follow the same arabic rules', () => {
  assert.equal(documentCountLabel('en', 0, plain), '0 documents');
  assert.equal(documentCountLabel('en', 1, plain), '1 document');
  assert.equal(documentCountLabel('ar', 0, plain), 'لا مستندات');
  assert.equal(documentCountLabel('ar', 1, plain), 'مستند واحد');
  assert.equal(documentCountLabel('ar', 2, plain), 'مستندين');
  assert.equal(documentCountLabel('ar', 12, plain), '12 مستنداً');
});
