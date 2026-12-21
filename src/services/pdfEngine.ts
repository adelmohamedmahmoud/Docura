/**
 * PDF engine contract.
 *
 * The reader never talks to a renderer directly: it asks a PdfPageSource for page
 * references. On device that source is backed by the native PDFium-class module; in
 * the preview harness it is backed by page bitmaps rasterised ahead of time, which
 * is enough to verify the reader's own behaviour (layout, paging, zoom, last-page
 * restore) without pretending the native renderer was exercised.
 */
export type PdfPageRef = {
  index: number;
  /** Image source the reader can draw. */
  uri: string;
  /** Page box in points, used for aspect ratio before the bitmap decodes. */
  widthPt: number;
  heightPt: number;
};

export type PdfPageSource = {
  id: string;
  title: string;
  /** Stable identity used to attach annotations (content hash when available). */
  identity?: string;
  pageCount: number;
  page(index: number): PdfPageRef | null;
  /**
   * Renders a page into a bitmap the reader can draw, when the engine renders lazily.
   * A page the source has not prepared yet comes back from page() as null, which is why the
   * reader asks for the pages it is about to show.
   */
  prepare?(index: number, targetWidthPx: number): Promise<PdfPageRef | null>;
  /**
   * Drops rendered pages so they are drawn again at a new density, which is what a zoom needs:
   * scaling the bitmap that is already there would only magnify the blur.
   */
  invalidate?(): void;
  /** Text layer for search, when the document has one. Null for scanned pages. */
  textForPage?(index: number): string | null;
};

export type PdfEngine = {
  readonly kind: 'native' | 'preview';
  open(uri: string, title: string): Promise<PdfPageSource>;
};

/**
 * Web/preview stub for opening a document. The device implementation
 * (pdfEngine.native.ts) asks the native renderer; here there is nothing to ask, so the
 * caller is told plainly that no page can be drawn.
 */
export async function openPdf(_uri: string, _title: string): Promise<PdfPageSource | null> {
  return null;
}
