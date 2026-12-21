/**
 * Flattening a marked-up document into a copy that keeps the marks everywhere.
 *
 * Sharing the original plus a sidecar annotation file only works inside DOCURA. To send
 * a marked-up document to someone else, the marks have to become part of the page. This
 * builds the plan, hands it to the native burner, and returns a new file. The original is
 * never modified, and the annotations stay in the app as well.
 *
 * The decisions live in `flatten.ts` (pure, tested); this file only reaches the engine.
 */
import type { Annotation } from './annotations';
import { buildFlattenPlan, flattenReadiness } from './flatten';
import {
  burnAnnotations,
  downloadFolderUsable,
  saveToDownloads,
  shareFile,
  toolkitAvailable,
  NativeUnavailable,
  type SavedFile,
} from './nativeToolkit';
import { downloadName } from './flatten';
import {
  DEFAULT_TARGET,
  resolveTarget,
  treeUriFor,
  type DownloadTarget,
  type ResolvedTarget,
  type StoredTarget,
} from './downloadTarget';

export { flattenReadiness, downloadName } from './flatten';
export type { FlattenReadiness, FlattenWarning } from './flatten';

export type FlattenResult = { path: string; sizeBytes: number };

/** Burns the marks into a new copy and returns it. Throws rather than faking success. */
export async function flattenCopy(uri: string, annotations: Annotation[]): Promise<FlattenResult> {
  if (!toolkitAvailable()) throw new NativeUnavailable('DocuraToolkit');
  const readiness = flattenReadiness(annotations, true);
  if (!readiness.ok) throw new Error(readiness.reason);
  return burnAnnotations(uri, buildFlattenPlan(annotations));
}

/**
 * The whole path a user sees: flatten, then hand the copy to another app. The original
 * document stays exactly as it was, and the marks stay editable inside DOCURA.
 */
export async function shareFlattened(uri: string, annotations: Annotation[], title: string): Promise<FlattenResult> {
  const result = await flattenCopy(uri, annotations);
  await shareFile(result.path, 'application/pdf', title);
  return result;
}

/**
 * Saving to the phone's Downloads folder. Both choices go through the same native save as
 * the share path, so there is one implementation of "put this file somewhere".
 */
/**
 * The destination for a save: the folder the user chose while its permission still works,
 * the public Downloads collection otherwise. Both choices below go through this one resolver.
 */
export async function downloadDestination(stored: StoredTarget): Promise<ResolvedTarget> {
  const usable = stored ? await downloadFolderUsable(stored.uri).catch(() => false) : false;
  return resolveTarget(stored, usable);
}

export async function downloadOriginal(
  uri: string,
  title: string,
  target: DownloadTarget = DEFAULT_TARGET,
): Promise<SavedFile> {
  if (!toolkitAvailable()) throw new NativeUnavailable('DocuraToolkit');
  return saveToDownloads(uri, downloadName(title, false), 'application/pdf', treeUriFor(target));
}

export async function downloadFlattened(
  uri: string,
  annotations: Annotation[],
  title: string,
  target: DownloadTarget = DEFAULT_TARGET,
): Promise<SavedFile> {
  const copy = await flattenCopy(uri, annotations);
  return saveToDownloads(copy.path, downloadName(title, true), 'application/pdf', treeUriFor(target));
}
