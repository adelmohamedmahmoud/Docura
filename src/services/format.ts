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
  if (bytes < 1000) return `${new Intl.NumberFormat(locale).format(Math.round(bytes))} ${units[0]}`;
  let value = bytes;
  let unit = 0;
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000;
    unit += 1;
  }
  const digits = value >= 100 ? 0 : 1;
  const number = new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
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

export function formatRelativeDate(iso: string, language: 'ar' | 'en', now = new Date()): string {
  const then = new Date(iso);
  const diffMs = now.getTime() - then.getTime();
  const minutes = Math.round(diffMs / 60000);
  const locale = language === 'ar' ? 'ar-EG' : 'en-US';
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });

  if (Math.abs(minutes) < 1) return rtf.format(0, 'minute');
  if (Math.abs(minutes) < 60) return rtf.format(-minutes, 'minute');
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return rtf.format(-hours, 'hour');
  const days = Math.round(hours / 24);
  if (Math.abs(days) < 7) return rtf.format(-days, 'day');
  const weeks = Math.round(days / 7);
  if (Math.abs(days) < 30) return rtf.format(-weeks, 'week');
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: days > 300 ? 'numeric' : undefined }).format(then);
}
