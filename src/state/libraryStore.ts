import { create } from 'zustand';
import type { DocumentItem, FolderItem, SortDirection, SortKey } from '../data/types';
import { defaultSettings, useSettings } from './settingsStore';
import { filterDocuments, sortDocuments } from '../services/libraryQuery';
import { activeDocuments } from '../services/trash';

export type LibraryState = {
  documents: DocumentItem[];
  folders: FolderItem[];
  search: string;
  sortKey: SortKey;
  sortDirection: SortDirection;
  selectionMode: boolean;
  selectedIds: string[];
  /** Total device capacity in bytes; 0 until a platform probe reports it. */
  deviceCapacityBytes: number;

  setDocuments: (docs: DocumentItem[]) => void;
  setFolders: (folders: FolderItem[]) => void;
  setSearch: (value: string) => void;
  setSort: (key: SortKey, direction?: SortDirection) => void;
  toggleFavorite: (id: string) => void;
  markOpened: (id: string) => void;
  rename: (id: string, name: string) => void;
  remove: (ids: string[]) => void;
  enterSelection: (id: string) => void;
  toggleSelected: (id: string) => void;
  exitSelection: () => void;
  setDeviceCapacity: (bytes: number) => void;
  visibleDocuments: (folderId?: string | null) => DocumentItem[];
  /** Documents in the trash, most recently deleted first. */
  trashedDocuments: () => DocumentItem[];
};

export const useLibrary = create<LibraryState>()((set, get) => ({
  documents: [],
  folders: [],
  search: '',
  sortKey: defaultSettings.defaultSort,
  sortDirection: 'desc',
  selectionMode: false,
  selectedIds: [],
  deviceCapacityBytes: 0,

  setDocuments: (docs) => set({ documents: docs }),
  setFolders: (folders) => set({ folders }),
  setSearch: (value) => set({ search: value }),
  setSort: (key, direction) =>
    set((state) => ({
      sortKey: key,
      sortDirection: direction ?? (state.sortKey === key ? (state.sortDirection === 'asc' ? 'desc' : 'asc') : 'asc'),
    })),
  toggleFavorite: (id) =>
    set((state) => ({
      documents: state.documents.map((doc) => (doc.id === id ? { ...doc, favorite: !doc.favorite } : doc)),
    })),
  markOpened: (id) =>
    set((state) => ({
      documents: state.documents.map((doc) =>
        doc.id === id ? { ...doc, lastOpenedAt: new Date().toISOString() } : doc,
      ),
    })),
  rename: (id, name) =>
    set((state) => ({ documents: state.documents.map((doc) => (doc.id === id ? { ...doc, name } : doc)) })),
  remove: (ids) => set((state) => ({ documents: state.documents.filter((doc) => !ids.includes(doc.id)), selectedIds: [], selectionMode: false })),
  enterSelection: (id) => set({ selectionMode: true, selectedIds: [id] }),
  toggleSelected: (id) =>
    set((state) => {
      const selectedIds = state.selectedIds.includes(id)
        ? state.selectedIds.filter((value) => value !== id)
        : [...state.selectedIds, id];
      return { selectedIds, selectionMode: selectedIds.length > 0 };
    }),
  exitSelection: () => set({ selectionMode: false, selectedIds: [] }),
  setDeviceCapacity: (bytes) => set({ deviceCapacityBytes: bytes }),

  trashedDocuments: () =>
    get()
      .documents.filter((doc) => Boolean(doc.deletedAt))
      .sort((a, b) => String(b.deletedAt).localeCompare(String(a.deletedAt))),

  visibleDocuments: (folderId) => {
    const state = get();
    const filtered = filterDocuments(activeDocuments(state.documents), {
      search: state.search,
      ...(folderId === undefined ? {} : { folderId }),
    });
    return sortDocuments(filtered, state.sortKey, state.sortDirection);
  },
}));

/** Keeps the library sort in step with the user's default in Settings. */
export function applyDefaultSort(key: SortKey) {
  useLibrary.getState().setSort(key, 'desc');
  useSettings.getState().setDefaultSort(key);
}
