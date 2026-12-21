/**
 * Library repository contract.
 *
 * The UI never touches SQL or the file system directly: it reads through this
 * interface, so the preview harness and the tests can run against an in-memory
 * implementation while the device runs the SQLite one.
 */
import type { DocumentItem, FolderItem, LibrarySnapshot } from './types';

export type DocumentRepository = {
  readonly kind: 'memory' | 'sqlite';
  load(): Promise<LibrarySnapshot>;
  upsertDocument(doc: DocumentItem): Promise<void>;
  deleteDocuments(ids: string[]): Promise<void>;
  setFavorite(id: string, favorite: boolean): Promise<void>;
  setLastPage(id: string, page: number): Promise<void>;
  upsertFolder(folder: FolderItem): Promise<void>;
  deleteFolder(id: string): Promise<void>;
};

export class MemoryRepository implements DocumentRepository {
  readonly kind = 'memory' as const;
  private documents: DocumentItem[];
  private folders: FolderItem[];

  constructor(snapshot: LibrarySnapshot = { documents: [], folders: [] }) {
    this.documents = [...snapshot.documents];
    this.folders = [...snapshot.folders];
  }

  async load(): Promise<LibrarySnapshot> {
    return { documents: [...this.documents], folders: [...this.folders] };
  }

  async upsertDocument(doc: DocumentItem): Promise<void> {
    this.documents = [...this.documents.filter((item) => item.id !== doc.id), doc];
  }

  async deleteDocuments(ids: string[]): Promise<void> {
    this.documents = this.documents.filter((item) => !ids.includes(item.id));
  }

  async setFavorite(id: string, favorite: boolean): Promise<void> {
    this.documents = this.documents.map((item) => (item.id === id ? { ...item, favorite } : item));
  }

  async setLastPage(id: string, page: number): Promise<void> {
    this.documents = this.documents.map((item) => (item.id === id ? { ...item, lastPage: page } : item));
  }

  async upsertFolder(folder: FolderItem): Promise<void> {
    this.folders = [...this.folders.filter((item) => item.id !== folder.id), folder];
  }

  async deleteFolder(id: string): Promise<void> {
    this.folders = this.folders.filter((item) => item.id !== id);
  }
}

export function createRepository(snapshot?: LibrarySnapshot): DocumentRepository {
  return new MemoryRepository(snapshot);
}
