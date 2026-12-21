/**
 * Annotation model.
 *
 * Coordinates are page-relative and normalised to 0..1, so an annotation keeps its
 * place when the page is zoomed, rotated, re-rendered at another scale, or drawn on
 * a different screen size. Nothing here depends on pixels.
 */
export type AnnotationKind = 'highlight' | 'underline' | 'strike' | 'ink' | 'note' | 'signature';

export type NormRect = { x: number; y: number; w: number; h: number };
export type NormPoint = { x: number; y: number };

export type Annotation = {
  id: string;
  kind: AnnotationKind;
  page: number;
  color: string;
  /** Rects for text-range marks; empty for ink. */
  rects: NormRect[];
  /** Strokes for freehand ink, in page-relative coordinates. */
  strokes?: NormPoint[][];
  /** Note body or signature label. */
  text?: string;
  /**
   * Stroke width and highlight thickness as a fraction of the page width, so a mark
   * keeps its weight at any zoom or screen size.
   */
  size?: number;
  createdAt: string;
};

export const DEFAULT_MARK_SIZE = 0.004;
/** Three pen/highlighter weights, page-relative. */
export const MARK_SIZES = [0.003, 0.006, 0.011] as const;
export type MarkSize = (typeof MARK_SIZES)[number];

export const ANNOTATION_COLORS = ['#FFD60A', '#FF9F0A', '#FF453A', '#0A84FF', '#30D158'] as const;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
/** Six decimals is finer than a pixel on any phone and keeps stored values clean. */
const round6 = (value: number) => Math.round(value * 1e6) / 1e6;

/** Normalises a drag into a positive-width rect inside the page. */
export function rectFromDrag(start: NormPoint, end: NormPoint): NormRect {
  const x = clamp01(Math.min(start.x, end.x));
  const y = clamp01(Math.min(start.y, end.y));
  const w = clamp01(Math.abs(end.x - start.x));
  const h = clamp01(Math.abs(end.y - start.y));
  return { x: round6(x), y: round6(y), w: round6(Math.min(w, 1 - x)), h: round6(Math.min(h, 1 - y)) };
}

/** Ignores accidental taps that would create an invisible annotation. */
export function isMeaningfulRect(rect: NormRect, minSize = 0.004): boolean {
  return rect.w >= minSize && rect.h >= minSize;
}

/**
 * Document identity for annotation storage.
 *
 * A content hash plus size survives rename, move and re-import. Until the native
 * hasher lands, callers pass the size and the file name, which is stable across a
 * move but not across a rename — recorded as a known limitation rather than hidden.
 */
export function documentIdentity(input: { contentHash?: string; sizeBytes: number; name: string }): string {
  if (input.contentHash) return `h:${input.contentHash}`;
  return `f:${input.sizeBytes}:${input.name}`;
}

const distance = (a: NormPoint, b: NormPoint) => Math.hypot(a.x - b.x, a.y - b.y);

/** True when a point lands on a mark, within a tolerance expressed in page units. */
export function hitsMark(annotation: Annotation, point: NormPoint, tolerance = 0.01): boolean {
  if (annotation.kind === 'ink' && annotation.strokes) {
    return annotation.strokes.some((stroke) =>
      stroke.some((vertex, index) => {
        if (distance(vertex, point) <= tolerance) return true;
        const next = stroke[index + 1];
        if (!next) return false;
        const dx = next.x - vertex.x;
        const dy = next.y - vertex.y;
        const lengthSquared = dx * dx + dy * dy;
        if (lengthSquared === 0) return false;
        const t = Math.max(0, Math.min(1, ((point.x - vertex.x) * dx + (point.y - vertex.y) * dy) / lengthSquared));
        return distance({ x: vertex.x + t * dx, y: vertex.y + t * dy }, point) <= tolerance;
      }),
    );
  }

  return annotation.rects.some(
    (rect) =>
      point.x >= rect.x - tolerance &&
      point.x <= rect.x + rect.w + tolerance &&
      point.y >= rect.y - tolerance &&
      point.y <= rect.y + rect.h + tolerance,
  );
}

/**
 * Splits one polyline wherever the eraser passes through it, so dragging over the
 * middle of a stroke leaves the two ends behind instead of deleting the whole line.
 */
export function splitStroke(stroke: NormPoint[], eraser: NormPoint[], radius: number): NormPoint[][] {
  // Densify first: a finger erases between sampled points, so cutting only at the
  // original vertices would let a slow drag fail to cut a straight line.
  const step = Math.max(radius / 2, 0.002);
  const dense: NormPoint[] = [];
  for (let index = 0; index < stroke.length; index += 1) {
    const vertex = stroke[index];
    if (!vertex) continue;
    dense.push(vertex);
    const next = stroke[index + 1];
    if (!next) continue;
    const span = distance(vertex, next);
    const steps = Math.floor(span / step);
    for (let s = 1; s <= steps; s += 1) {
      const t = s / (steps + 1);
      dense.push({ x: vertex.x + (next.x - vertex.x) * t, y: vertex.y + (next.y - vertex.y) * t });
    }
  }

  const segments: NormPoint[][] = [];
  let current: NormPoint[] = [];

  for (const vertex of dense) {
    const erased = eraser.some((point) => distance(vertex, point) <= radius);
    if (erased) {
      if (current.length > 1) segments.push(current);
      current = [];
    } else {
      current.push(vertex);
    }
  }
  if (current.length > 1) segments.push(current);
  return segments;
}

/**
 * Applies an eraser path to a set of marks.
 *
 * Text marks are removed whole when the eraser touches them; ink is split, keeping the
 * parts the eraser did not cross. Returns the surviving marks plus how many changed, so
 * the caller can skip a history entry when nothing was hit.
 */
export function eraseMarks(
  annotations: Annotation[],
  eraser: NormPoint[],
  radius = 0.012,
  idFactory: () => string = () => `an-${Math.random().toString(36).slice(2, 10)}`,
): { next: Annotation[]; changed: number } {
  if (eraser.length === 0) return { next: annotations, changed: 0 };

  let changed = 0;
  const next: Annotation[] = [];

  for (const annotation of annotations) {
    const touched = eraser.some((point) => hitsMark(annotation, point, radius));
    if (!touched) {
      next.push(annotation);
      continue;
    }

    if (annotation.kind !== 'ink' || !annotation.strokes) {
      changed += 1;
      continue;
    }

    let split = false;
    const survivingStrokes: NormPoint[][] = [];
    for (const stroke of annotation.strokes) {
      const pieces = splitStroke(stroke, eraser, radius);
      if (pieces.length === 1 && pieces[0]?.length === stroke.length) {
        survivingStrokes.push(stroke);
      } else {
        split = true;
        survivingStrokes.push(...pieces);
      }
    }

    if (!split) {
      next.push(annotation);
      continue;
    }

    changed += 1;
    for (const stroke of survivingStrokes) {
      next.push({ ...annotation, id: idFactory(), rects: [], strokes: [stroke] });
    }
  }

  return { next, changed };
}

export function annotationsForPage(annotations: Annotation[], page: number): Annotation[] {
  return annotations.filter((annotation) => annotation.page === page);
}

export type AnnotationHistory = { past: Annotation[][]; present: Annotation[]; future: Annotation[][] };

export const emptyHistory = (): AnnotationHistory => ({ past: [], present: [], future: [] });

const HISTORY_LIMIT = 50;

export function commit(history: AnnotationHistory, next: Annotation[]): AnnotationHistory {
  return {
    past: [...history.past, history.present].slice(-HISTORY_LIMIT),
    present: next,
    future: [],
  };
}

export function undo(history: AnnotationHistory): AnnotationHistory {
  const previous = history.past[history.past.length - 1];
  if (!previous) return history;
  return { past: history.past.slice(0, -1), present: previous, future: [history.present, ...history.future] };
}

export function redo(history: AnnotationHistory): AnnotationHistory {
  const next = history.future[0];
  if (!next) return history;
  return { past: [...history.past, history.present], present: next, future: history.future.slice(1) };
}

export function canUndo(history: AnnotationHistory): boolean {
  return history.past.length > 0;
}

export function canRedo(history: AnnotationHistory): boolean {
  return history.future.length > 0;
}

/** Serialised form stored next to the library index, so annotations survive restarts. */
export type AnnotationFile = { version: 1; docKey: string; annotations: Annotation[] };

export function serialiseAnnotations(docKey: string, annotations: Annotation[]): string {
  const payload: AnnotationFile = { version: 1, docKey, annotations };
  return JSON.stringify(payload);
}

export function deserialiseAnnotations(raw: string): AnnotationFile | null {
  try {
    const parsed = JSON.parse(raw) as AnnotationFile;
    if (parsed.version !== 1 || typeof parsed.docKey !== 'string' || !Array.isArray(parsed.annotations)) return null;
    return parsed;
  } catch {
    return null;
  }
}
