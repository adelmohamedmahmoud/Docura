import type { DocumentItem } from '../data/types';
import { countByKind } from './libraryQuery';

export type StorageSummary = {
  documentCount: number;
  totalBytes: number;
  largest: DocumentItem | null;
  byGroup: Array<{ group: 'pdf' | 'word' | 'slides' | 'sheet' | 'image' | 'text'; count: number; bytes: number }>;
};

const GROUPS = ['pdf', 'word', 'slides', 'sheet', 'image', 'text'] as const;

function groupOf(kind: DocumentItem['kind']): (typeof GROUPS)[number] {
  switch (kind) {
    case 'pdf': return 'pdf';
    case 'doc': case 'docx': case 'odt': case 'rtf': return 'word';
    case 'ppt': case 'pptx': case 'odp': return 'slides';
    case 'xls': case 'xlsx': case 'ods': case 'csv': return 'sheet';
    case 'jpg': case 'png': case 'webp': return 'image';
    default: return 'text';
  }
}

export function summariseStorage(documents: DocumentItem[]): StorageSummary {
  const byGroup = GROUPS.map((group) => ({ group, count: 0, bytes: 0 }));
  let totalBytes = 0;
  let largest: DocumentItem | null = null;

  for (const doc of documents) {
    totalBytes += doc.sizeBytes;
    const bucket = byGroup.find((b) => b.group === groupOf(doc.kind));
    if (bucket) {
      bucket.count += 1;
      bucket.bytes += doc.sizeBytes;
    }
    if (!largest || doc.sizeBytes > largest.sizeBytes) largest = doc;
  }

  return { documentCount: documents.length, totalBytes, largest, byGroup };
}

/** Percentage of a device's capacity that DOCURA's own library occupies. */
export function usageRatio(totalBytes: number, capacityBytes: number): number {
  if (capacityBytes <= 0) return 0;
  return Math.min(1, Math.max(0, totalBytes / capacityBytes));
}

export { countByKind };
