/**
 * SQLite-backed library index (Android).
 *
 * Only metadata lives in SQLite: the documents themselves stay where the user put
 * them and are reached through the Storage Access Framework URI stored here.
 */
import { open } from '@op-engineering/op-sqlite';
import type { DocumentItem, FolderItem, LibrarySnapshot } from './types';
import type { DocumentRepository } from './repository';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  modified_at TEXT NOT NULL,
  folder_id TEXT,
  favorite INTEGER NOT NULL DEFAULT 0,
  last_opened_at TEXT,
  page_count INTEGER,
  last_page INTEGER,
  uri TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_documents_folder ON documents(folder_id);
CREATE INDEX IF NOT EXISTS idx_documents_modified ON documents(modified_at DESC);
CREATE INDEX IF NOT EXISTS idx_documents_favorite ON documents(favorite);

CREATE TABLE IF NOT EXISTS folders (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  parent_id TEXT,
  created_at TEXT NOT NULL,
  color TEXT,
  deleted_at TEXT
);
`;

type DocumentRow = {
  id: string;
  name: string;
  kind: string;
  size_bytes: number;
  modified_at: string;
  folder_id: string | null;
  favorite: number;
  last_opened_at: string | null;
  page_count: number | null;
  last_page: number | null;
  uri: string;
  deleted_at: string | null;
};

export class SqliteRepository implements DocumentRepository {
  readonly kind = 'sqlite' as const;
  private db = open({ name: 'docura.db' });
  private ready: Promise<void>;

  constructor() {
    // CREATE TABLE IF NOT EXISTS leaves an existing table alone, so a database written by an
    // earlier build has no deleted_at column. Adding it is a one-time no-op error when it is
    // already there, which is exactly what a migration should be.
    this.ready = this.db
      .execute(SCHEMA)
      .then(() => this.db.execute('ALTER TABLE documents ADD COLUMN deleted_at TEXT'))
      .then(() => this.db.execute('ALTER TABLE folders ADD COLUMN color TEXT'))
      .then(() => this.db.execute('ALTER TABLE folders ADD COLUMN deleted_at TEXT'))
      .then(() => undefined)
      .catch(() => undefined);
  }

  async load(): Promise<LibrarySnapshot> {
    await this.ready;
    const docs = await this.db.execute('SELECT * FROM documents ORDER BY modified_at DESC');
    const folders = await this.db.execute('SELECT * FROM folders ORDER BY name COLLATE NOCASE');
    return {
      documents: (docs.rows as DocumentRow[]).map((row) => ({
        id: row.id,
        name: row.name,
        kind: row.kind as DocumentItem['kind'],
        sizeBytes: row.size_bytes,
        modifiedAt: row.modified_at,
        folderId: row.folder_id,
        favorite: row.favorite === 1,
        lastOpenedAt: row.last_opened_at,
        pageCount: row.page_count ?? undefined,
        lastPage: row.last_page ?? undefined,
        uri: row.uri,
        deletedAt: row.deleted_at ?? null,
      })),
      folders: (
        folders.rows as Array<{
          id: string;
          name: string;
          parent_id: string | null;
          created_at: string;
          color: string | null;
          deleted_at: string | null;
        }>
      ).map((row) => ({
        id: row.id,
        name: row.name,
        parentId: row.parent_id,
        createdAt: row.created_at,
        color: row.color ?? null,
        deletedAt: row.deleted_at ?? null,
      })),
    };
  }

  async upsertDocument(doc: DocumentItem): Promise<void> {
    await this.ready;
    await this.db.execute(
      `INSERT INTO documents (id, name, kind, size_bytes, modified_at, folder_id, favorite, last_opened_at, page_count, last_page, uri, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name, kind = excluded.kind, size_bytes = excluded.size_bytes,
         modified_at = excluded.modified_at, folder_id = excluded.folder_id,
         favorite = excluded.favorite, last_opened_at = excluded.last_opened_at,
         page_count = excluded.page_count, last_page = excluded.last_page, uri = excluded.uri,
         deleted_at = excluded.deleted_at`,
      [doc.id, doc.name, doc.kind, doc.sizeBytes, doc.modifiedAt, doc.folderId, doc.favorite ? 1 : 0, doc.lastOpenedAt, doc.pageCount ?? null, doc.lastPage ?? null, doc.uri, doc.deletedAt ?? null],
    );
  }

  async deleteDocuments(ids: string[]): Promise<void> {
    await this.ready;
    if (ids.length === 0) return;
    const placeholders = ids.map(() => '?').join(',');
    await this.db.execute(`DELETE FROM documents WHERE id IN (${placeholders})`, ids);
  }

  async setFavorite(id: string, favorite: boolean): Promise<void> {
    await this.ready;
    await this.db.execute('UPDATE documents SET favorite = ? WHERE id = ?', [favorite ? 1 : 0, id]);
  }

  async setLastPage(id: string, page: number): Promise<void> {
    await this.ready;
    await this.db.execute('UPDATE documents SET last_page = ? WHERE id = ?', [page, id]);
  }

  async deleteFolder(id: string): Promise<void> {
    await this.ready;
    await this.db.execute('DELETE FROM folders WHERE id = ?', [id]);
  }

  async upsertFolder(folder: FolderItem): Promise<void> {
    await this.ready;
    await this.db.execute(
      `INSERT INTO folders (id, name, parent_id, created_at, color, deleted_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, parent_id = excluded.parent_id,
         color = excluded.color, deleted_at = excluded.deleted_at`,
      [folder.id, folder.name, folder.parentId, folder.createdAt, folder.color ?? null, folder.deletedAt ?? null],
    );
  }
}

export function createRepository(): DocumentRepository {
  return new SqliteRepository();
}
