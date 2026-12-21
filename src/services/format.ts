import type { FileKind } from '../data/types';

const UNITS = {
  en: ['B', 'KB', 'MB', 'GB', 'TB'],
  ar: ['بايت', 'ك.ب', 'م.ب', 'ج.ب', 'ت.ب'],
} as const;

/** Decimal (not binary) units, matching how Android's own file manager reports sizes. */
export function formatBytes(bytes: number, language: 'ar' | 'en' = 'en'): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  const locale = language === 'ar' ? 'ar-EG' : 'en-US';
  const units = UNITS[language];
  if (bytes < 1000) return `${formatNumber(Math.round(bytes), locale)} ${units[0]}`;
  let value = bytes;
  let unit = 0;
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000;
    unit += 1;
  }
  const digits = value >= 100 ? 0 : 1;
  const number = formatNumber(value, locale, digits);
  return `${number} ${units[unit]}`;
}

export function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  if (dot <= 0 || dot === name.length - 1) return '';
  return name.slice(dot + 1).toLowerCase();
}

export function nameWithoutExtension(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
}

const KIND_BY_EXTENSION: Record<string, FileKind> = {
  pdf: 'pdf',
  doc: 'doc', docx: 'docx',
  ppt: 'ppt', pptx: 'pptx',
  xls: 'xls', xlsx: 'xlsx',
  txt: 'txt', rtf: 'rtf', csv: 'csv',
  odt: 'odt', ods: 'ods', odp: 'odp',
  jpg: 'jpg', jpeg: 'jpg', png: 'png', webp: 'webp',
};

export function kindFromName(name: string): FileKind {
  return KIND_BY_EXTENSION[extensionOf(name)] ?? 'unknown';
}

/** Formats DOCURA can open or convert, from the brief's supported-formats matrix. */
export const SUPPORTED_KINDS: FileKind[] = [
  'pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx',
  'txt', 'rtf', 'csv', 'odt', 'ods', 'odp', 'jpg', 'png', 'webp',
];

export function kindGroup(kind: FileKind): 'pdf' | 'word' | 'slides' | 'sheet' | 'image' | 'text' {
  switch (kind) {
    case 'pdf': return 'pdf';
    case 'doc': case 'docx': case 'odt': case 'rtf': return 'word';
    case 'ppt': case 'pptx': case 'odp': return 'slides';
    case 'xls': case 'xlsx': case 'ods': case 'csv': return 'sheet';
    case 'jpg': case 'png': case 'webp': return 'image';
    default: return 'text';
  }
}

const KIND_LABELS: Record<FileKind, { ar: string; en: string }> = {
  pdf: { ar: 'PDF', en: 'PDF' },
  doc: { ar: 'Word', en: 'Word' },
  docx: { ar: 'Word', en: 'Word' },
  ppt: { ar: 'PowerPoint', en: 'PowerPoint' },
  pptx: { ar: 'PowerPoint', en: 'PowerPoint' },
  xls: { ar: 'Excel', en: 'Excel' },
  xlsx: { ar: 'Excel', en: 'Excel' },
  txt: { ar: 'نص', en: 'Text' },
  rtf: { ar: 'Rich text', en: 'Rich text' },
  csv: { ar: 'CSV', en: 'CSV' },
  odt: { ar: 'مستند', en: 'Document' },
  ods: { ar: 'جدول', en: 'Spreadsheet' },
  odp: { ar: 'عرض', en: 'Presentation' },
  jpg: { ar: 'صورة', en: 'Image' },
  png: { ar: 'صورة', en: 'Image' },
  webp: { ar: 'صورة', en: 'Image' },
  unknown: { ar: 'ملف', en: 'File' },
};

export function kindLabel(kind: FileKind, language: 'ar' | 'en'): string {
  return KIND_LABELS[kind][language];
}

/** Short badge text drawn on a thumbnail: PDF, DOCX, XLSX… */
export function kindBadge(kind: FileKind): string {
  switch (kind) {
    case 'jpg': case 'png': case 'webp': return 'IMG';
    case 'unknown': return 'FILE';
    default: return kind.toUpperCase();
  }
}

/**
 * Locale-aware digits, with a plain fallback.
 *
 * Every Intl call here is guarded: a Hermes build can ship without a formatter, and a
 * missing one used to be fatal. `Intl.RelativeTimeFormat` is exactly that case on Android,
 * where it is absent, and calling it threw "undefined cannot be used as a constructor"
 * inside the home screen's render, which closed the app the moment a document was added.
 */
export function formatNumber(value: number, locale: string, digits?: number): string {
  try {
    const formatter =
      digits === undefined
        ? new Intl.NumberFormat(locale)
        : new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
    return formatter.format(value);
  } catch {
    return digits === undefined ? String(Math.round(value)) : value.toFixed(digits);
  }
}

function formatDate(locale: string, date: Date, includeYear: boolean): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'short',
      year: includeYear ? 'numeric' : undefined,
    }).format(date);
  } catch {
    const day = date.getDate();
    const month = date.getMonth() + 1;
    const year = date.getFullYear();
    return includeYear ? `${day}/${month}/${year}` : `${day}/${month}`;
  }
}

/** "قبل دقيقتين" / "2 minutes ago", written out so no Intl.RelativeTimeFormat is needed. */
function agoArabic(count: number, one: string, two: string, few: string, many: string): string {
  const digits = formatNumber(count, 'ar-EG');
  if (count === 1) return `قبل ${one}`;
  if (count === 2) return `قبل ${two}`;
  if (count >= 3 && count <= 10) return `قبل ${digits} ${few}`;
  return `قبل ${digits} ${many}`;
}

function agoEnglish(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural} ago`;
}

export function formatRelativeDate(iso: string, language: 'ar' | 'en', now = new Date()): string {
  const then = new Date(iso);
  const locale = language === 'ar' ? 'ar-EG' : 'en-US';
  const diffMs = now.getTime() - then.getTime();

  // A future or unreadable timestamp gets the plain date: it is a document, not a countdown.
  if (!Number.isFinite(diffMs) || diffMs < 0) {
    return formatDate(locale, then, then.getFullYear() !== now.getFullYear());
  }

  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return language === 'ar' ? 'الآن' : 'just now';
  if (minutes < 60) {
    return language === 'ar' ? agoArabic(minutes, 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة') : agoEnglish(minutes, 'minute', 'minutes');
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return language === 'ar' ? agoArabic(hours, 'ساعة', 'ساعتين', 'ساعات', 'ساعة') : agoEnglish(hours, 'hour', 'hours');
  }
  const days = Math.floor(hours / 24);
  if (days < 7) {
    return language === 'ar' ? agoArabic(days, 'يوم', 'يومين', 'أيام', 'يوم') : agoEnglish(days, 'day', 'days');
  }
  if (days < 30) {
    const weeks = Math.floor(days / 7);
    return language === 'ar' ? agoArabic(weeks, 'أسبوع', 'أسبوعين', 'أسابيع', 'أسبوع') : agoEnglish(weeks, 'week', 'weeks');
  }
  return formatDate(locale, then, days > 300);
}
