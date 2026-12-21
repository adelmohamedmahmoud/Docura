import { create } from 'zustand';
import type { PdfPageSource } from '../services/pdfEngine';

export type ReaderState = {
  source: PdfPageSource | null;
  /** 0-based index of the page currently on screen. */
  currentPage: number;
  zoom: 'fit' | 'actual' | 'large';
  chromeVisible: boolean;
  setSource: (source: PdfPageSource | null) => void;
  setCurrentPage: (page: number) => void;
  setZoom: (zoom: ReaderState['zoom']) => void;
  toggleChrome: () => void;
};

export const useReader = create<ReaderState>()((set) => ({
  source: null,
  currentPage: 0,
  zoom: 'fit',
  chromeVisible: true,
  setSource: (source) => set({ source, currentPage: 0 }),
  setCurrentPage: (currentPage) => set({ currentPage }),
  setZoom: (zoom) => set({ zoom }),
  toggleChrome: () => set((state) => ({ chromeVisible: !state.chromeVisible })),
}));
