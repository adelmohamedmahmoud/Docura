import { getRepository, loadLibrary } from './libraryService';
import { useLibrary } from '../state/libraryStore';
import { downloadOriginal, downloadDestination } from './flattenService';
import { DEFAULT_TARGET } from './downloadTarget';
import { NativeUnavailable } from './nativeToolkit';
import type { DocumentItem } from '../data/types';

/**
 * The two things a long press on a file offers: take a copy to the phone, or delete it.
 *
 * Both go through the services the rest of the app already uses, so a download lands where
 * the reader's own save lands, and a delete only marks the document: it leaves the library and
 * waits in the trash, and the file on the device is never touched.
 */

export type FileActionResult = { ok: boolean; message: string };

/** Copies the file to the phone's Downloads folder. */
export async function downloadDocument(doc: DocumentItem): Promise<FileActionResult> {
  try {
    const destination = await downloadDestination(null);
    const saved = await downloadOriginal(doc.uri, doc.name, destination.target ?? DEFAULT_TARGET);
    return { ok: true, message: saved.fileName };
  } catch (error) {
    if (error instanceof NativeUnavailable) return { ok: false, message: 'unavailable' };
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
}

export async function deleteDocument(doc: DocumentItem): Promise<FileActionResult> {
  try {
    await getRepository().upsertDocument({ ...doc, deletedAt: new Date().toISOString() });
    await loadLibrary();
    return { ok: true, message: doc.name };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
}

export async function restoreDocument(doc: DocumentItem): Promise<FileActionResult> {
  try {
    await getRepository().upsertDocument({ ...doc, deletedAt: null });
    await loadLibrary();
    return { ok: true, message: doc.name };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
}

/** Empties the trash for good: the index rows go, the files on the device stay. */
export async function emptyTrash(): Promise<FileActionResult> {
  try {
    const state = useLibrary.getState();
    const ids = state.documents.filter((item) => item.deletedAt).map((item) => item.id);
    const folderIds = state.folders.filter((item) => item.deletedAt).map((item) => item.id);
    if (ids.length === 0 && folderIds.length === 0) return { ok: true, message: '0' };
    const repo = getRepository();
    if (ids.length > 0) await repo.deleteDocuments(ids);
    for (const id of folderIds) await repo.deleteFolder(id);
    await loadLibrary();
    return { ok: true, message: String(ids.length + folderIds.length) };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
}
