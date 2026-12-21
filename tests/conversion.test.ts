import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONVERSIONS, conversionById, conversionsFrom, resolveSupport, limitNoteKey } from '../src/services/conversion';

const always = () => true;
const never = () => false;

test('every conversion has a unique id', () => {
  const ids = CONVERSIONS.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('nothing unsupported is ever reported as runnable, even with every module present', () => {
  for (const conversion of CONVERSIONS) {
    if (conversion.support === 'unsupported') {
      assert.equal(resolveSupport(conversion, always), 'unsupported', conversion.id);
    }
  }
});

test('an unsupported conversion always explains itself', () => {
  for (const conversion of CONVERSIONS.filter((c) => c.support === 'unsupported')) {
    assert.notEqual(conversion.limit, 'none', conversion.id);
    assert.ok(limitNoteKey(conversion));
  }
});

test('Office to PDF is refused with the real reason, not promised', () => {
  const docx = conversionById('docxToPdf');
  assert.ok(docx);
  assert.equal(docx!.support, 'unsupported');
  assert.equal(docx!.limit, 'needs-render-engine');
});

test('an on-device conversion with no module in this build reports pending', () => {
  const images = conversionById('imagesToPdf')!;
  assert.equal(resolveSupport(images, never), 'pending');
  assert.equal(resolveSupport(images, always), 'on-device');
});

test('text to PDF is on-device but declared Latin-only', () => {
  const text = conversionById('textToPdf')!;
  assert.equal(text.support, 'on-device');
  assert.equal(text.limit, 'latin-text-only');
  assert.equal(limitNoteKey(text), 'convert.limit.latin-text-only');
});

test('conversionsFrom lists only conversions of that source, in table order', () => {
  const fromPdf = conversionsFrom('pdf');
  assert.ok(fromPdf.length >= 3);
  assert.ok(fromPdf.every((c) => c.from === 'pdf'));
  assert.equal(conversionsFrom('odt').length, 1);
});

test('unknown ids resolve to null rather than guessing', () => {
  assert.equal(conversionById('pdfToHologram'), null);
});
