/**
 * Count phrases for the two languages, kept pure so they can be tested without React Native.
 *
 * Arabic does not have two plural forms: 1, 2, 3-10 and 11+ each take a different word, and
 * the count is spelled out rather than shown as a number for one and two. English only needs
 * the singular/plural pair.
 */
export type Language = 'ar' | 'en';

const AR_ITEM = { one: 'عنصر واحد', two: 'عنصرين', few: 'عناصر', many: 'عنصراً' } as const;

export function countLabel(language: Language, count: number, format: (value: number) => string): string {
  if (language === 'en') {
    return count === 1 ? `1 item` : `${format(count)} items`;
  }
  if (count === 0) return 'لا عناصر';
  if (count === 1) return AR_ITEM.one;
  if (count === 2) return AR_ITEM.two;
  const n = format(count);
  // 3-10 take the plural, 11 and above take the accusative singular.
  return count <= 10 ? `${n} ${AR_ITEM.few}` : `${n} ${AR_ITEM.many}`;
}

const AR_DOCUMENT = { one: 'مستند واحد', two: 'مستندين', few: 'مستندات', many: 'مستنداً' } as const;

/** The same rules for the document count under a screen title. */
export function documentCountLabel(language: Language, count: number, format: (value: number) => string): string {
  if (language === 'en') return count === 1 ? '1 document' : `${format(count)} documents`;
  if (count === 0) return 'لا مستندات';
  if (count === 1) return AR_DOCUMENT.one;
  if (count === 2) return AR_DOCUMENT.two;
  const n = format(count);
  return count <= 10 ? `${n} ${AR_DOCUMENT.few}` : `${n} ${AR_DOCUMENT.many}`;
}
