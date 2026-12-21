/** Domain model. Files live on the device; DOCURA only stores an index of them. */
export type FileKind =
  | 'pdf' | 'doc' | 'docx' | 'ppt' | 'pptx' | 'xls' | 'xlsx'
  | 'txt' | 'rtf' | 'csv' | 'odt' | 'ods' | 'odp'
  | 'jpg' | 'png' | 'webp' | 'unknown';

export type DocumentItem = {
  id: string;
  /** File name including extension, e.g. "تقرير التدريب.pdf". */
  name: string;
  kind: FileKind;
  sizeBytes: number;
  /** ISO 8601. */
  modifiedAt: string;
  /** null = root of the DOCURA library. */
  folderId: string | null;
  favorite: boolean;
  lastOpenedAt: string | null;
  pageCount?: number;
  lastPage?: number;
  /** content:// URI handed to us by the Storage Access Framework. */
  uri: string;
};

export type FolderItem = {
  id: string;
  name: string;
  parentId: string | null;
  createdAt: string;
};

export type LibrarySnapshot = {
  documents: DocumentItem[];
  folders: FolderItem[];
};

export type SortKey = 'date' | 'name' | 'size' | 'type';
export type SortDirection = 'asc' | 'desc';

export type DocumentQuery = {
  search?: string;
  kinds?: FileKind[];
  folderId?: string | null;
  favoritesOnly?: boolean;
};
