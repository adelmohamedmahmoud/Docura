import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parsePageRanges,
  planMerge,
  planSplit,
  planReorder,
  planDelete,
  planRotate,
  planCompressToTarget,
  estimateBytes,
} from '../src/services/pdfToolkit';

test('page ranges parse single pages, closed ranges and open ends', () => {
  assert.deepEqual(parsePageRanges('1-3, 5, 8-', 10).pages, [0, 1, 2, 4, 7, 8, 9]);
  assert.deepEqual(parsePageRanges('7', 10).pages, [6]);
  assert.deepEqual(parsePageRanges(' 3 , 1 ', 10).pages, [0, 2]);
});

test('page ranges reject out-of-bounds pages instead of clamping silently', () => {
  const result = parsePageRanges('1-99', 10);
  assert.equal(result.pages.length, 0);
  assert.equal(result.error?.kind, 'outOfBounds');
});

test('page ranges reject nonsense and empty input', () => {
  assert.equal(parsePageRanges('abc', 10).error?.kind, 'syntax');
  assert.equal(parsePageRanges('   ', 10).error?.kind, 'empty');
});

test('merge needs two files and reports the total', () => {
  assert.equal(planMerge([{ uri: 'a', pageCount: 3 }]).valid, false);
  const plan = planMerge([{ uri: 'a', pageCount: 3 }, { uri: 'b', pageCount: 4 }]);
  assert.equal(plan.valid, true);
  assert.equal(plan.totalPages, 7);
  assert.deepEqual(plan.inputs, ['a', 'b']);
});

test('reordering moves a page and keeps the rest in order', () => {
  assert.deepEqual(planReorder(4, 0, 2), [1, 2, 0, 3]);
  assert.deepEqual(planReorder(4, 3, 0), [3, 0, 1, 2]);
  assert.deepEqual(planReorder(4, 1, 1), [0, 1, 2, 3]);
});

test('deleting pages keeps the remaining order', () => {
  assert.deepEqual(planDelete(5, [1, 3]), [0, 2, 4]);
});

test('rotating applies to the pages asked for only', () => {
  assert.deepEqual(planRotate([0, 2], 90), [{ page: 0, degrees: 90 }, { page: 2, degrees: 90 }]);
});

test('splitting reuses range parsing', () => {
  assert.deepEqual(planSplit(10, '1-2').outputs, [[0, 1]]);
  assert.equal(planSplit(10, 'nonsense').error?.kind, 'syntax');
});

test('compressing to a target picks a quality that should fit', () => {
  const estimate = planCompressToTarget(10_000_000, 2_000_000);
  assert.equal(estimate.achievable, true);
  assert.ok(estimate.estimatedBytes <= 2_000_000);
  assert.ok(estimate.quality >= 0.35 && estimate.quality <= 1);
});

test('an impossible target is refused with the smallest achievable size', () => {
  const estimate = planCompressToTarget(10_000_000, 100_000);
  assert.equal(estimate.achievable, false);
  assert.equal(estimate.estimatedBytes, estimateBytes(10_000_000, 0.35));
  assert.match(estimate.note, /smallest readable/);
});

test('a file already under the target is left alone', () => {
  const estimate = planCompressToTarget(1_000, 2_000);
  assert.equal(estimate.quality, 1);
  assert.equal(estimate.achievable, true);
});
