/**
 * Android PDF engine, backed by the native `DocuraPdf` module (PdfRenderer).
 *
 * The module renders one page at a time into the app cache, so memory stays flat
 * whatever the document size. This file has not been exercised on a device: the
 * development machine cannot compile Android code. The contract it consumes is the
 * one the reader already uses, and `isNativeAvailable('pdf')` keeps the UI honest
 * until the module is actually present in a build.
 */
import { NativeModules } from 'react-native';
import { isNativeAvailable } from './nativeBridge';
import type { PdfEngine, PdfPageRef, PdfPageSource } from './pdfEngine';

type RenderedPage = {
  path: string;
  widthPx: number;
  heightPx: number;
  widthPt: number;
  heightPt: number;
  pageCount: number;
};

type DocuraPdfModule = {
  getPageCount(uri: string): Promise<number>;
  renderPage(uri: string, index: number, targetWidthPx: number): Promise<RenderedPage>;
  clearCache(): Promise<boolean>;
};

const nativeModule = (): DocuraPdfModule | null =>
  (NativeModules as Record<string, DocuraPdfModule | undefined>).DocuraPdf ?? null;

class NativePdfSource implements PdfPageSource {
  readonly id: string;
  readonly title: string;
  readonly identity?: string;
  private cache = new Map<number, PdfPageRef>();

  constructor(
    private module: DocuraPdfModule,
    private uri: string,
    title: string,
    readonly pageCount: number,
    identity?: string,
  ) {
    this.id = uri;
    this.title = title;
    this.identity = identity;
  }

  page(index: number): PdfPageRef | null {
    const cached = this.cache.get(index);
    if (cached) return cached;
    return null;
  }

  /** Drops the rendered pages so the next request draws them at the new size. */
  invalidate(): void {
    this.cache.clear();
  }

  /** Renders a page and caches its reference; the reader calls this ahead of scroll. */
  async prepare(index: number, targetWidthPx: number): Promise<PdfPageRef | null> {
    const existing = this.cache.get(index);
    if (existing) return existing;
    const rendered = await this.module.renderPage(this.uri, index, Math.max(320, Math.round(targetWidthPx)));
    const ref: PdfPageRef = {
      index,
      uri: rendered.path,
      widthPt: rendered.widthPt,
      heightPt: rendered.heightPt,
    };
    this.cache.set(index, ref);
    return ref;
  }
}

export const pdfEngine: PdfEngine | null = isNativeAvailable('pdf')
  ? {
      kind: 'native',
      async open(uri: string, title: string): Promise<PdfPageSource> {
        const module = nativeModule();
        if (!module) throw new Error('DocuraPdf module missing');
        const pageCount = await module.getPageCount(uri);
        return new NativePdfSource(module, uri, title, pageCount, `h:${uri}`);
      },
    }
  : null;

export async function openPdf(uri: string, title: string): Promise<PdfPageSource | null> {
  if (!pdfEngine) return null;
  return pdfEngine.open(uri, title);
}
