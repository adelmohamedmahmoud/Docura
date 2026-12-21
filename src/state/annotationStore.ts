import { create } from 'zustand';
import {
  commit,
  emptyHistory,
  eraseMarks,
  redo,
  undo,
  type Annotation,
  type AnnotationHistory,
  type NormPoint,
} from '../services/annotations';
import { appStore } from '../services/persist';
import { addRecentColour as addRecentColourPure } from '../services/color';
import { loadAnnotations, saveAnnotations } from '../services/annotationPersistence';

type ByDocument = Record<string, AnnotationHistory>;

const RECENT_KEY = 'docura.annotation.recentColours';

function loadRecentColours(): string[] {
  try {
    const raw = appStore.get(RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === 'string').slice(0, 8) : [];
  } catch {
    return [];
  }
}

export type MarkTool = 'read' | 'pen' | 'eraser' | 'note' | 'signature';

export type AnnotationState = {
  byDocument: ByDocument;
  activeColor: string;
  activeKind: Annotation['kind'];
  /**
   * 'read' is the reader's normal state and draws nothing: a drag turns the page and a pinch
   * zooms. 'pen' draws ink or a selection, 'eraser' removes, 'note' places a text note,
   * 'signature' draws a stroke that is stored as a signature. Drawing is only ever a mode the
   * user chose; it used to be the default, so every swipe left a mark.
   */
  tool: MarkTool;
  markSize: number;
  recentColours: string[];
  addRecentColour: (hex: string) => void;
  setTool: (tool: MarkTool) => void;
  setMarkSize: (size: number) => void;
  setActiveColor: (color: string) => void;
  setActiveKind: (kind: Annotation['kind']) => void;
  add: (docKey: string, annotation: Annotation) => void;
  remove: (docKey: string, id: string) => void;
  clear: (docKey: string) => void;
  undo: (docKey: string) => void;
  /** Erases along a path in one history step. Returns how many marks changed. */
  erase: (docKey: string, points: NormPoint[]) => number;
  redo: (docKey: string) => void;
  list: (docKey: string) => Annotation[];
  /** Loads stored marks for a document into the store (idempotent). */
  hydrate: (docKey: string) => void;
};

const historyFor = (state: AnnotationState, docKey: string): AnnotationHistory =>
  state.byDocument[docKey] ?? emptyHistory();

export const useAnnotations = create<AnnotationState>()((set, get) => ({
  byDocument: {},
  activeColor: '#FFD60A',
  activeKind: 'highlight',
  tool: 'read',
  markSize: 0.006,
  recentColours: loadRecentColours(),
  addRecentColour: (hex) =>
    set((state) => {
      const recentColours = addRecentColourPure(state.recentColours, hex);
      try {
        appStore.set(RECENT_KEY, JSON.stringify(recentColours));
      } catch {
        // Recents are a convenience; a failed write must not break drawing.
      }
      return { recentColours };
    }),
  setTool: (tool) => set({ tool }),
  setMarkSize: (markSize) => set({ markSize }),
  setActiveColor: (activeColor) => set({ activeColor }),
  setActiveKind: (activeKind) => set({ activeKind }),
  add: (docKey, annotation) =>
    set((state) => {
      const history = historyFor(state, docKey);
      const next = commit(history, [...history.present, annotation]);
      saveAnnotations(appStore, docKey, next.present);
      return { byDocument: { ...state.byDocument, [docKey]: next } };
    }),
  remove: (docKey, id) =>
    set((state) => {
      const history = historyFor(state, docKey);
      const next = commit(history, history.present.filter((a) => a.id !== id));
      saveAnnotations(appStore, docKey, next.present);
      return { byDocument: { ...state.byDocument, [docKey]: next } };
    }),
  clear: (docKey) =>
    set((state) => {
      const next = commit(historyFor(state, docKey), []);
      saveAnnotations(appStore, docKey, next.present);
      return { byDocument: { ...state.byDocument, [docKey]: next } };
    }),
  undo: (docKey) =>
    set((state) => {
      const next = undo(historyFor(state, docKey));
      saveAnnotations(appStore, docKey, next.present);
      return { byDocument: { ...state.byDocument, [docKey]: next } };
    }),
  redo: (docKey) =>
    set((state) => {
      const next = redo(historyFor(state, docKey));
      saveAnnotations(appStore, docKey, next.present);
      return { byDocument: { ...state.byDocument, [docKey]: next } };
    }),
  erase: (docKey, points) => {
    const state = get();
    const history = historyFor(state, docKey);
    const { next, changed } = eraseMarks(history.present, points);
    if (changed === 0) return 0;
    const committed = commit(history, next);
    saveAnnotations(appStore, docKey, committed.present);
    set({ byDocument: { ...state.byDocument, [docKey]: committed } });
    return changed;
  },
  list: (docKey) => get().byDocument[docKey]?.present ?? [],
  hydrate: (docKey) =>
    set((state) => {
      if (state.byDocument[docKey]) return state;
      const stored = loadAnnotations(appStore, docKey);
      if (stored.length === 0) return state;
      return { byDocument: { ...state.byDocument, [docKey]: { past: [], present: stored, future: [] } } };
    }),
}));
