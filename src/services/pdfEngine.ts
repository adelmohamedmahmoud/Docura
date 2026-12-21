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
  /** Text layer for search, when the document has one. Null for scanned pages. */
  textForPage?(index: number): string | null;
};

export type PdfEngine = {
  readonly kind: 'native' | 'preview';
  open(uri: string, title: string): Promise<PdfPageSource>;
};
