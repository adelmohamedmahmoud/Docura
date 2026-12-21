/**
 * Library service — the one place that talks to the repository.
 *
 * Screens and stores call these functions; they never construct a repository
 * themselves, so the platform switch (SQLite on device, memory in preview) stays
 * in a single module.
 */
import { createRepository, type DocumentRepository } from '../data/repository';
import { useLibrary } from '../state/libraryStore';
import type { DocumentItem, FolderItem } from '../data/types';
import { kindFromName } from './format';

let repository: DocumentRepository | null = null;

export function getRepository(): DocumentRepository {
  if (!repository) repository = createRepository();
  return repository;
}

export async function loadLibrary(): Promise<void> {
  const snapshot = await getRepository().load();
  const store = useLibrary.getState();
  store.setDocuments(snapshot.documents);
  store.setFolders(snapshot.folders);
}

/**
 * Adds files chosen by the user. The picker supplies a Storage Access Framework
 * URI per file; DOCURA stores the metadata and keeps the URI, it never copies the
 * document.
 */
export async function importPickedFiles(files: Array<{ uri: string; name: string; sizeBytes: number }>): Promise<DocumentItem[]> {
  const imported: DocumentItem[] = files.map((file, index) => ({
    id: `doc-${Date.now()}-${index}`,
    name: file.name,
    kind: kindFromName(file.name),
    sizeBytes: file.sizeBytes,
    modifiedAt: new Date().toISOString(),
    folderId: null,
    favorite: false,
    lastOpenedAt: null,
    uri: file.uri,
  }));

  const repo = getRepository();
  for (const doc of imported) {
    await repo.upsertDocument(doc);
  }
  await loadLibrary();
  return imported;
}

/**
 * Creates a folder in the library index. The browse screen's "New folder" chip had no press
 * handler at all, so tapping it did nothing; this is the path it now calls.
 */
export async function createFolderEverywhere(name: string, parentId: string | null = null): Promise<FolderItem> {
  const folder: FolderItem = {
    id: `folder-${Date.now()}`,
    name: name.trim(),
    parentId,
    createdAt: new Date().toISOString(),
  };
  await getRepository().upsertFolder(folder);
  const snapshot = await getRepository().load();
  useLibrary.getState().setFolders(snapshot.folders);
  return folder;
}

/** Remembers the page a reader stopped on, so the next open lands there. */
export async function rememberPage(id: string, page: number): Promise<void> {
  await getRepository().setLastPage(id, page);
  useLibrary.setState((state) => ({
    documents: state.documents.map((doc) => (doc.id === id ? { ...doc, lastPage: page } : doc)),
  }));
}

export async function setFavoriteEverywhere(id: string, favorite: boolean): Promise<void> {
  await getRepository().setFavorite(id, favorite);
  useLibrary.getState().toggleFavorite(id);
}

export async function deleteEverywhere(ids: string[]): Promise<void> {
  await getRepository().deleteDocuments(ids);
  useLibrary.getState().remove(ids);
}
