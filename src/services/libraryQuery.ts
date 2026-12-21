import type { DocumentItem, DocumentQuery, SortDirection, SortKey } from '../data/types';
import { kindFromName } from './format';

/**
 * Arabic-aware normalisation for search: strips diacritics and unifies the
 * letter forms people type interchangeably (أ إ آ ا، ى ي، ة ه).
 */
export function normalizeForSearch(input: string): string {
  return input
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '') // tashkeel, superscript alef, tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ة/g, 'ه')
    // Arabic-Indic and Persian digits to Latin: a phone's Arabic keyboard types ٢ where the file
    // name may hold 2, and a search that treats them as different letters finds nothing.
    .replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchesQuery(doc: DocumentItem, rawQuery: string): boolean {
  const query = normalizeForSearch(rawQuery);
  if (!query) return true;
  const haystack = normalizeForSearch(`${doc.name} ${doc.kind}`);
  return query.split(' ').every((token) => haystack.includes(token));
}

export function filterDocuments(documents: DocumentItem[], query: DocumentQuery): DocumentItem[] {
  return documents.filter((doc) => {
    if (query.favoritesOnly && !doc.favorite) return false;
    if (query.kinds && query.kinds.length > 0 && !query.kinds.includes(doc.kind)) return false;
    if (query.folderId !== undefined && doc.folderId !== query.folderId) return false;
    if (query.search && !matchesQuery(doc, query.search)) return false;
    return true;
  });
}

/**
 * A collator, or a plain comparison when the engine has none.
 *
 * Intl.Collator is not guaranteed on every Hermes build, and an unguarded `new` on a missing
 * constructor throws inside render, which closes a release build. Sorting a list must never
 * be able to do that.
 */
function makeCollator(): { compare(a: string, b: string): number } {
  try {
    return new Intl.Collator(['ar', 'en'], { numeric: true, sensitivity: 'base' });
  } catch {
    return { compare: (a: string, b: string) => a.localeCompare(b) };
  }
}

export function sortDocuments(documents: DocumentItem[], key: SortKey, direction: SortDirection = 'asc'): DocumentItem[] {
  const collator = makeCollator();
  const sorted = [...documents].sort((a, b) => {
    switch (key) {
      case 'name': return collator.compare(a.name, b.name);
      case 'size': return a.sizeBytes - b.sizeBytes;
      case 'type': return collator.compare(a.kind, b.kind) || collator.compare(a.name, b.name);
      case 'date':
      default: return new Date(a.modifiedAt).getTime() - new Date(b.modifiedAt).getTime();
    }
  });
  return direction === 'desc' ? sorted.reverse() : sorted;
}

/** Most recent first, capped — the Home "Recent" shelf. */
export function recentDocuments(documents: DocumentItem[], limit = 6): DocumentItem[] {
  return [...documents]
    .sort((a, b) => new Date(b.lastOpenedAt ?? b.modifiedAt).getTime() - new Date(a.lastOpenedAt ?? a.modifiedAt).getTime())
    .slice(0, limit);
}

export function favoriteDocuments(documents: DocumentItem[]): DocumentItem[] {
  return sortDocuments(documents.filter((d) => d.favorite), 'date', 'desc');
}

export type KindCount = { kind: DocumentItem['kind']; count: number; bytes: number };

export function countByKind(documents: DocumentItem[]): KindCount[] {
  const map = new Map<DocumentItem['kind'], KindCount>();
  for (const doc of documents) {
    const entry = map.get(doc.kind) ?? { kind: doc.kind, count: 0, bytes: 0 };
    entry.count += 1;
    entry.bytes += doc.sizeBytes;
    map.set(doc.kind, entry);
  }
  return [...map.values()].sort((a, b) => b.count - a.count);
}

/**
 * Duplicate candidates: same normalised name and same byte size. Cheap, offline,
 * and deliberately conservative — it flags candidates for the user, never deletes.
 */
export function duplicateCandidates(documents: DocumentItem[]): DocumentItem[][] {
  const groups = new Map<string, DocumentItem[]>();
  for (const doc of documents) {
    const key = `${normalizeForSearch(doc.name)}::${doc.sizeBytes}`;
    const list = groups.get(key) ?? [];
    list.push(doc);
    groups.set(key, list);
  }
  return [...groups.values()].filter((list) => list.length > 1);
}

/** Imports can arrive without an extension; the kind is then inferred from the name. */
export function normalizeImportName(name: string): string {
  return name.replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').trim();
}

export function inferKind(name: string) {
  return kindFromName(name);
}
