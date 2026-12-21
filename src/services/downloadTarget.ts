/**
 * Where a download goes, and what happens when that choice stops being usable.
 *
 * Pure decisions only: the picker, the persisted permission and the write are native. This
 * module decides which destination a save should use, whether a stored choice still works,
 * and what the sheet says about it, so both choices in the sheet share one resolver.
 */

export type DownloadTarget =
  | { kind: 'downloads' }
  | { kind: 'folder'; uri: string; name: string };

export const DEFAULT_TARGET: DownloadTarget = { kind: 'downloads' };

export type StoredTarget = { uri: string; name: string } | null;

export function targetFromStored(stored: StoredTarget): DownloadTarget {
  if (!stored || stored.uri.length === 0) return DEFAULT_TARGET;
  return { kind: 'folder', uri: stored.uri, name: stored.name };
}

export type ResolvedTarget = {
  target: DownloadTarget;
  /** True when a chosen folder could not be used and the default took over. */
  fellBack: boolean;
};

/**
 * Decides the destination for one save. `folderUsable` is the native answer to "is the
 * persisted permission still granted and does the folder still exist", so a revoked or
 * deleted folder lands on Downloads with a message instead of failing.
 */
export function resolveTarget(stored: StoredTarget, folderUsable: boolean): ResolvedTarget {
  const target = targetFromStored(stored);
  if (target.kind === 'downloads') return { target, fellBack: false };
  if (folderUsable) return { target, fellBack: false };
  return { target: DEFAULT_TARGET, fellBack: true };
}

/** The tree URI the native save should write into, or null for the public collection. */
export function treeUriFor(target: DownloadTarget): string | null {
  return target.kind === 'folder' ? target.uri : null;
}
