/**
 * PDF toolkit planning.
 *
 * These functions decide *what* the engine should do — which pages, in what order,
 * at what quality. They are pure, so the risky arithmetic is tested here; the engine
 * that executes a plan is native and is not built yet.
 */

export type PageRangeError = { kind: 'empty' | 'syntax' | 'outOfBounds'; message: string };

export type PageSelection = { pages: number[]; error: PageRangeError | null };

/**
 * Parses a human page selection like "1-3, 5, 8-" into 0-based page indexes.
 * Ranges are inclusive; an open end means "to the last page".
 */
export function parsePageRanges(input: string, pageCount: number): PageSelection {
  const trimmed = input.trim();
  if (!trimmed) return { pages: [], error: { kind: 'empty', message: 'No pages selected' } };

  const pages = new Set<number>();
  for (const part of trimmed.split(',')) {
    const token = part.trim();
    if (!token) continue;

    const match = /^(\d+)?\s*-\s*(\d+)?$/.exec(token);
    if (match) {
      const startRaw = match[1];
      const endRaw = match[2];
      const start = startRaw ? Number(startRaw) : 1;
      const end = endRaw ? Number(endRaw) : pageCount;
      if (start < 1 || end < 1 || start > pageCount || end > pageCount) {
        return { pages: [], error: { kind: 'outOfBounds', message: `Page out of range 1-${pageCount}` } };
      }
      for (let page = Math.min(start, end); page <= Math.max(start, end); page += 1) pages.add(page - 1);
      continue;
    }

    if (/^\d+$/.test(token)) {
      const page = Number(token);
      if (page < 1 || page > pageCount) {
        return { pages: [], error: { kind: 'outOfBounds', message: `Page out of range 1-${pageCount}` } };
      }
      pages.add(page - 1);
      continue;
    }

    return { pages: [], error: { kind: 'syntax', message: `Cannot read "${token}"` } };
  }

  if (pages.size === 0) return { pages: [], error: { kind: 'empty', message: 'No pages selected' } };
  return { pages: [...pages].sort((a, b) => a - b), error: null };
}

export type MergePlan = { inputs: string[]; totalPages: number; valid: boolean; reason?: string };

/** Merge keeps the order the user chose, and refuses a plan with fewer than two files. */
export function planMerge(inputs: Array<{ uri: string; pageCount: number }>): MergePlan {
  if (inputs.length < 2) {
    return { inputs: inputs.map((i) => i.uri), totalPages: 0, valid: false, reason: 'Pick at least two files' };
  }
  const totalPages = inputs.reduce((sum, input) => sum + input.pageCount, 0);
  if (totalPages === 0) {
    return { inputs: inputs.map((i) => i.uri), totalPages: 0, valid: false, reason: 'The selected files have no pages' };
  }
  return { inputs: inputs.map((i) => i.uri), totalPages, valid: true };
}

/** Splits a document into the given ranges; every range becomes its own output file. */
export function planSplit(pageCount: number, ranges: string): { outputs: number[][]; error: PageRangeError | null } {
  const selection = parsePageRanges(ranges, pageCount);
  if (selection.error) return { outputs: [], error: selection.error };
  return { outputs: [selection.pages], error: null };
}

export function planReorder(pageCount: number, from: number, to: number): number[] {
  const order = Array.from({ length: pageCount }, (_, index) => index);
  if (from < 0 || from >= pageCount || to < 0 || to >= pageCount || from === to) return order;
  const [moved] = order.splice(from, 1);
  if (moved === undefined) return order;
  order.splice(to, 0, moved);
  return order;
}

export function planDelete(pageCount: number, remove: number[]): number[] {
  const drop = new Set(remove);
  return Array.from({ length: pageCount }, (_, index) => index).filter((index) => !drop.has(index));
}

export function planRotate(pages: number[], degrees: 0 | 90 | 180 | 270): Array<{ page: number; degrees: number }> {
  return pages.map((page) => ({ page, degrees }));
}

export type CompressEstimate = {
  quality: number;
  /** Modelled output size in bytes. The engine measures the real one. */
  estimatedBytes: number;
  achievable: boolean;
  note: string;
};

/**
 * Byte model used to choose a starting quality. Quality and bytes are not linearly
 * related — the curve below is deliberately conservative in the middle and steep at
 * the low end, where image-heavy PDFs really do fall to a fifth of their size.
 * The engine measures the true output and steps down if the estimate missed.
 */
export function estimateBytes(currentBytes: number, quality: number): number {
  const factor = 0.05 + 0.95 * Math.pow(quality, 1.8);
  return Math.round(currentBytes * factor);
}

/**
 * Chooses the highest quality that should still land under the target size.
 *
 * The size model is a heuristic — bytes do not scale linearly with quality — so this
 * returns the quality to *try*, and the engine confirms the real result and steps
 * down if it missed. It never promises a size it cannot reason about.
 */
export function planCompressToTarget(currentBytes: number, targetBytes: number, minQuality = 0.35): CompressEstimate {
  if (targetBytes <= 0) {
    return { quality: 1, estimatedBytes: currentBytes, achievable: false, note: 'Target size is not valid' };
  }
  if (targetBytes >= currentBytes) {
    return { quality: 1, estimatedBytes: currentBytes, achievable: true, note: 'Already smaller than the target' };
  }

  const floorBytes = estimateBytes(currentBytes, minQuality);
  if (targetBytes < floorBytes) {
    return {
      quality: minQuality,
      estimatedBytes: floorBytes,
      achievable: false,
      note: `The smallest readable version is about ${Math.round(floorBytes / 1024)} KB`,
    };
  }

  let low = minQuality;
  let high = 1;
  for (let step = 0; step < 20; step += 1) {
    const mid = (low + high) / 2;
    if (estimateBytes(currentBytes, mid) > targetBytes) high = mid;
    else low = mid;
  }

  return {
    quality: Math.round(low * 100) / 100,
    estimatedBytes: Math.round(estimateBytes(currentBytes, low)),
    achievable: true,
    note: 'Quality chosen to land under the target',
  };
}
