import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compressToTarget } from '../src/services/compressRunner';

/** A fake engine whose output size follows the same curve the planner models. */
const engine = (currentBytes: number) => {
  const calls: number[] = [];
  const compress = async (quality: number) => {
    calls.push(quality);
    const sizeBytes = Math.round(currentBytes * (0.05 + 0.95 * Math.pow(quality, 1.8)));
    return { path: `out-${quality}.pdf`, sizeBytes };
  };
  return { compress, calls };
};

test('a file already under the target is reported as met without calling the engine', async () => {
  const { compress, calls } = engine(1000);
  const result = await compressToTarget({ currentBytes: 800, targetBytes: 1000, compress });
  assert.equal(result.status, 'met');
  assert.equal(calls.length, 0);
});

test('a reachable target is met in one attempt at a quality that fits', async () => {
  const { compress, calls } = engine(4_000_000);
  const result = await compressToTarget({ currentBytes: 4_000_000, targetBytes: 1_000_000, compress });
  assert.equal(result.status, 'met');
  if (result.status !== 'met') return;
  assert.ok(result.sizeBytes <= 1_000_000);
  assert.equal(calls.length, 1);
});

test('when the first attempt overshoots, the runner re-plans from the measured size and steps down', async () => {
  let n = 0;
  const sizes = [2_000_000, 900_000];
  const compress = async (quality: number) => {
    const sizeBytes = sizes[n++] ?? 900_000;
    return { path: `out-${quality}.pdf`, sizeBytes };
  };
  const result = await compressToTarget({ currentBytes: 4_000_000, targetBytes: 1_000_000, compress });
  assert.equal(result.status, 'met');
  if (result.status !== 'met') return;
  assert.equal(result.attempts.length, 2);
  assert.ok(result.attempts[1]!.quality < result.attempts[0]!.quality);
});

test('an impossible target returns the smallest copy made, with the shortfall stated', async () => {
  const { compress } = engine(4_000_000);
  const result = await compressToTarget({ currentBytes: 4_000_000, targetBytes: 10_000, compress, maxAttempts: 4 });
  assert.equal(result.status, 'best-effort');
  if (result.status !== 'best-effort') return;
  assert.ok(result.sizeBytes > 10_000);
  assert.equal(result.shortfallBytes, result.sizeBytes - 10_000);
  // The planner already knows the target is under the floor, so it starts there and
  // makes a single honest attempt instead of burning four engine calls to prove it.
  assert.equal(result.attempts.length, 1);
  assert.equal(result.attempts[0]!.quality, 0.35);
});

test('a document that barely shrinks still gets stepped down until the floor, then reports the shortfall', async () => {
  const calls: number[] = [];
  const compress = async (quality: number) => {
    calls.push(quality);
    // Stubborn file: only ever shrinks 15%, whatever quality it is given.
    return { path: `out-${quality}.pdf`, sizeBytes: 850_000 };
  };
  const result = await compressToTarget({ currentBytes: 4_000_000, targetBytes: 800_000, compress, maxAttempts: 4 });
  assert.equal(result.status, 'best-effort');
  assert.ok(calls.length >= 2);
  assert.ok(calls.every((quality) => quality >= 0.35));
  assert.ok(calls[calls.length - 1]! < calls[0]!);
});

test('quality never falls below the readable floor', async () => {
  const { compress, calls } = engine(4_000_000);
  await compressToTarget({ currentBytes: 4_000_000, targetBytes: 1, compress, minQuality: 0.4 });
  assert.ok(calls.every((quality) => quality >= 0.4), `saw ${calls.join(', ')}`);
});

test('the engine is never called more than the attempt cap allows', async () => {
  const { compress, calls } = engine(4_000_000);
  await compressToTarget({ currentBytes: 4_000_000, targetBytes: 1, compress, maxAttempts: 2 });
  assert.ok(calls.length <= 2);
});

test('an engine failure with no usable output is reported as failed, not as a result', async () => {
  const result = await compressToTarget({
    currentBytes: 4_000_000,
    targetBytes: 1_000_000,
    compress: async () => {
      throw new Error('engine exploded');
    },
  });
  assert.equal(result.status, 'failed');
  if (result.status !== 'failed') return;
  assert.equal(result.reason, 'engine exploded');
});

test('an invalid size is refused instead of dividing by zero', async () => {
  const { compress, calls } = engine(1000);
  const result = await compressToTarget({ currentBytes: 0, targetBytes: 500, compress });
  assert.equal(result.status, 'failed');
  assert.equal(calls.length, 0);
});
