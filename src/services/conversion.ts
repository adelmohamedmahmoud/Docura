/**
 * Conversion capability map.
 *
 * The app is on-device by default, so every conversion is listed here with what it
 * really does on this device. Nothing is advertised as working because a similar
 * feature exists elsewhere: a conversion either has an engine behind it or it says
 * plainly why it does not.
 *
 * Two kinds of "no":
 *  - `needs-render-engine` — Office formats need a layout engine (LibreOffice-class)
 *    to become PDF. Bundling one adds hundreds of megabytes and a licence to audit;
 *    parsing DOCX by hand would silently lose layout, which is worse than saying no.
 *  - `no-office-writer` — writing DOCX/XLSX back out is a different, equally large
 *    engine. DOCURA reads and organises documents; it does not author Office files.
 *
 * A conversion can also be on-device and still limited: text to PDF uses the PDF base
 * fonts, which cannot shape Arabic. That is reported, not hidden.
 */
import type { NativeCapability } from './nativeBridge';

export type SourceKind = 'pdf' | 'docx' | 'xlsx' | 'pptx' | 'odt' | 'txt' | 'image';
export type OutputKind = 'pdf' | 'image' | 'txt' | 'docx';

/** `on-device` runs here; `pending` is written but not in this binary; `unsupported` cannot run here at all. */
export type ConversionSupport = 'on-device' | 'pending' | 'unsupported';

export type ConversionLimit = 'none' | 'latin-text-only' | 'layout-flattened' | 'needs-render-engine' | 'no-office-writer';

export type Conversion = {
  /** Also the i18n key suffix: `convert.<id>`. */
  id: string;
  from: SourceKind;
  to: OutputKind;
  support: ConversionSupport;
  limit: ConversionLimit;
  /** Which native module executes it. */
  capability: NativeCapability;
};

export const CONVERSIONS: Conversion[] = [
  { id: 'imagesToPdf', from: 'image', to: 'pdf', support: 'on-device', limit: 'none', capability: 'toolkit' },
  { id: 'textToPdf', from: 'txt', to: 'pdf', support: 'on-device', limit: 'latin-text-only', capability: 'toolkit' },
  { id: 'pdfToText', from: 'pdf', to: 'txt', support: 'on-device', limit: 'none', capability: 'toolkit' },
  { id: 'pdfToImages', from: 'pdf', to: 'image', support: 'on-device', limit: 'none', capability: 'toolkit' },
  { id: 'pdfToPdfCompressed', from: 'pdf', to: 'pdf', support: 'on-device', limit: 'layout-flattened', capability: 'toolkit' },
  { id: 'docxToPdf', from: 'docx', to: 'pdf', support: 'unsupported', limit: 'needs-render-engine', capability: 'converter' },
  { id: 'xlsxToPdf', from: 'xlsx', to: 'pdf', support: 'unsupported', limit: 'needs-render-engine', capability: 'converter' },
  { id: 'pptxToPdf', from: 'pptx', to: 'pdf', support: 'unsupported', limit: 'needs-render-engine', capability: 'converter' },
  { id: 'odtToPdf', from: 'odt', to: 'pdf', support: 'unsupported', limit: 'needs-render-engine', capability: 'converter' },
  { id: 'pdfToDocx', from: 'pdf', to: 'docx', support: 'unsupported', limit: 'no-office-writer', capability: 'converter' },
];

export function conversionById(id: string): Conversion | null {
  return CONVERSIONS.find((conversion) => conversion.id === id) ?? null;
}

export function conversionsFrom(kind: SourceKind): Conversion[] {
  return CONVERSIONS.filter((conversion) => conversion.from === kind);
}

/**
 * What the running binary can actually do right now. An `on-device` conversion whose
 * module is missing from this build reports `pending`, so the UI keeps saying
 * "not available yet" until a binary really contains the engine.
 */
export function resolveSupport(conversion: Conversion, hasModule: (capability: NativeCapability) => boolean): ConversionSupport {
  if (conversion.support === 'unsupported') return 'unsupported';
  return hasModule(conversion.capability) ? 'on-device' : 'pending';
}

/** The i18n key explaining a limit, or null when there is nothing to explain. */
export function limitNoteKey(conversion: Conversion): string | null {
  return conversion.limit === 'none' ? null : `convert.limit.${conversion.limit}`;
}
