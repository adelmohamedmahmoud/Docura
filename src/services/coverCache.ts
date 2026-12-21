import { NativeModules } from 'react-native';
import type { DocumentItem } from '../data/types';

/**
 * Covers for PDF cards: the page the reader stopped on, rendered small.
 *
 * Two rules keep this cheap enough to sit inside a list:
 *  - a cover is rendered once per document, page and size, and the result is remembered for the
 *    life of the process, so scrolling a library never re-renders a page it has already drawn;
 *  - a cover is only ever requested at the size of the card, never at screen size, so the bitmap
 *    is a few kilobytes instead of a few megabytes.
 *
 * The page is part of the key, so when the reader records a new last page the card asks for a
 * different cover and the old one is simply no longer asked for.
 */

type RenderedPage = { path: string };
type PdfModule = { renderPage(uri: string, index: number, targetWidthPx: number): Promise<RenderedPage> };

const module = (): PdfModule | null =>
  (NativeModules as Record<string, PdfModule | undefined>).DocuraPdf ?? null;

const covers = new Map<string, string>();
const inFlight = new Map<string, Promise<string | null>>();

/** Round the width so a card at 96 and one at 97 do not render two bitmaps. */
function widthBucket(widthPx: number): number {
  return Math.max(80, Math.min(400, Math.round(widthPx / 16) * 16));
}

export function coverKey(doc: Pick<DocumentItem, 'id' | 'uri' | 'lastPage'>, widthPx: number): string {
  return `${doc.id}|${doc.uri}|${doc.lastPage ?? 0}|${widthBucket(widthPx)}`;
}

/** The cover already rendered for this document at this size, if there is one. */
export function cachedCover(doc: Pick<DocumentItem, 'id' | 'uri' | 'lastPage'>, widthPx: number): string | null {
  return covers.get(coverKey(doc, widthPx)) ?? null;
}

/**
 * The cover for a document: the page it was left on, or null when this document has no page to
 * draw (not a PDF, no renderer on this platform, or the file cannot be opened any more).
 */
export async function coverFor(
  doc: Pick<DocumentItem, 'id' | 'uri' | 'lastPage' | 'kind'>,
  widthPx: number,
): Promise<string | null> {
  if (doc.kind !== 'pdf') return null;
  const pdf = module();
  if (!pdf) return null;
  const key = coverKey(doc, widthPx);
  const cached = covers.get(key);
  if (cached) return cached;
  const running = inFlight.get(key);
  if (running) return running;

  const job = (async () => {
    try {
      const page = Math.max(0, doc.lastPage ?? 0);
      const rendered = await pdf.renderPage(doc.uri, page, widthBucket(widthPx));
      covers.set(key, rendered.path);
      return rendered.path;
    } catch {
      // A file that moved or a page that no longer exists falls back to the drawn cover: a card
      // must never be blank because a thumbnail failed.
      return null;
    } finally {
      inFlight.delete(key);
    }
  })();
  inFlight.set(key, job);
  return job;
}

/** Drops the covers for one document, for when it is deleted or its file changes. */
export function forgetCovers(id: string): void {
  for (const key of [...covers.keys()]) {
    if (key.startsWith(`${id}|`)) covers.delete(key);
  }
}
