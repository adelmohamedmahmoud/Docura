import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveTarget, targetFromStored, treeUriFor } from '../src/services/downloadTarget';

const stored = { uri: 'content://tree/primary%3ADocuments', name: 'Documents' };

test('with nothing stored, the destination is the public Downloads collection', () => {
  assert.deepEqual(targetFromStored(null), { kind: 'downloads' });
  assert.equal(treeUriFor({ kind: 'downloads' }), null);
});

test('a stored folder is used while its permission still works', () => {
  const resolved = resolveTarget(stored, true);
  assert.equal(resolved.fellBack, false);
  assert.equal(treeUriFor(resolved.target), stored.uri);
});

test('a revoked or deleted folder falls back to Downloads and says so', () => {
  const resolved = resolveTarget(stored, false);
  assert.deepEqual(resolved.target, { kind: 'downloads' });
  assert.equal(resolved.fellBack, true);
});

test('an empty stored uri is treated as no choice at all', () => {
  assert.deepEqual(targetFromStored({ uri: '', name: 'x' }), { kind: 'downloads' });
});
