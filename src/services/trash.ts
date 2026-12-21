import { useCallback } from 'react';

/**
 * Trash decisions, kept pure so the rules are testable and the screens stay thin.
 *
 * Deleting a file in a document app is the easiest way to lose someone's work, so a delete
 * only marks the document: it leaves the library and appears in the trash, and it can come
 * back until the trash is emptied. The file itself is never touched, because DOCURA only
 * holds the Storage Access Framework URI the user granted.
 */

export type Trashable = { id: string; deletedAt?: string | null };

/** Documents that belong in the library right now. */
export function activeDocuments<T extends Trashable>(documents: T[]): T[] {
  return documents.filter((doc) => !doc.deletedAt);
}

/** Documents sitting in the trash, most recently deleted first. */
export function trashedDocuments<T extends Trashable>(documents: T[]): T[] {
  return documents
    .filter((doc) => Boolean(doc.deletedAt))
    .sort((a, b) => String(b.deletedAt).localeCompare(String(a.deletedAt)));
}

/** The timestamp a delete records, so the trash can order itself. */
export function trashStamp(now: Date = new Date()): string {
  return now.toISOString();
}
