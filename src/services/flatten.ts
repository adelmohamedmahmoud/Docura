/**
 * Flattening annotations into a shareable copy.
 *
 * The app never mutates the user's original file. Flattening builds a draw plan in
 * page-relative coordinates; the native renderer burns that plan into a *new* copy
 * that is shared or saved. This module owns the plan, which is pure and testable;
 * the burn-in step is native and is not implemented yet.
 */
import type { Annotation, NormRect } from './annotations';

export type FlattenOp =
  | { type: 'rect'; page: number; rect: NormRect; color: string; opacity: number }
  | { type: 'stroke'; page: number; points: Array<{ x: number; y: number }>; color: string; width: number }
  | { type: 'text'; page: number; at: { x: number; y: number }; text: string; color: string };

const RECT_OPACITY: Record<Annotation['kind'], number> = {
  highlight: 0.38,
  underline: 0.9,
  strike: 0.9,
  ink: 0.95,
  note: 0.95,
  signature: 0.95,
};

/** Converts stored annotations into a flat list of draw operations, ordered by page. */
export function buildFlattenPlan(annotations: Annotation[]): FlattenOp[] {
  const ops: FlattenOp[] = [];

  for (const annotation of [...annotations].sort((a, b) => a.page - b.page)) {
    if (annotation.kind === 'ink' && annotation.strokes) {
      for (const stroke of annotation.strokes) {
        if (stroke.length > 1) {
          ops.push({ type: 'stroke', page: annotation.page, points: stroke, color: annotation.color, width: 2 });
        }
      }
      continue;
    }

    if (annotation.kind === 'note' && annotation.text) {
      const first = annotation.rects[0];
      ops.push({
        type: 'text',
        page: annotation.page,
        at: { x: first?.x ?? 0.08, y: first?.y ?? 0.08 },
        text: annotation.text,
        color: annotation.color,
      });
      continue;
    }

    for (const rect of annotation.rects) {
      ops.push({
        type: 'rect',
        page: annotation.page,
        rect: annotation.kind === 'underline' ? { ...rect, y: rect.y + rect.h, h: 0.002 } : rect,
        color: annotation.color,
        opacity: RECT_OPACITY[annotation.kind],
      });
    }
  }

  return ops;
}

export function pagesWithMarks(annotations: Annotation[]): number[] {
  return [...new Set(annotations.map((annotation) => annotation.page))].sort((a, b) => a - b);
}

/** A share of an annotated document always asks for a flattened copy, never the original. */
export function shareIntentFor(documentName: string, annotations: Annotation[]): { flatten: boolean; pages: number[] } {
  return { flatten: annotations.length > 0, pages: pagesWithMarks(annotations) };
}

/** Why a document cannot be flattened, or what the user should know before it is. */
export type FlattenReadiness =
  | { ok: true; opCount: number; warnings: FlattenWarning[] }
  | { ok: false; reason: 'no-annotations' | 'no-engine' };

export type FlattenWarning = 'arabic-note' | 'signature-fixed';

const ARABIC = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;

/**
 * Says whether flattening can run and what the user should know first. An Arabic note
 * would be drawn with a Latin font by the burner, so it comes out as garbage; the app
 * warns rather than producing a file that looks broken.
 */
export function flattenReadiness(annotations: Annotation[], enginePresent: boolean): FlattenReadiness {
  if (!enginePresent) return { ok: false, reason: 'no-engine' };
  const ops = buildFlattenPlan(annotations);
  if (ops.length === 0) return { ok: false, reason: 'no-annotations' };

  const warnings: FlattenWarning[] = [];
  if (annotations.some((annotation) => annotation.kind === 'note' && ARABIC.test(annotation.text ?? ''))) {
    warnings.push('arabic-note');
  }
  if (annotations.some((annotation) => annotation.kind === 'signature')) {
    warnings.push('signature-fixed');
  }
  return { ok: true, opCount: ops.length, warnings };
}


/** The name a saved file gets: the document's own name, made safe for a Downloads folder. */
export function downloadName(title: string, marked: boolean, extension = 'pdf'): string {
  const stem = title
    .replace(/\.[A-Za-z0-9]{1,5}$/, '')
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .trim();
  const base = stem.length > 0 ? stem : 'DOCURA';
  return marked ? `${base} (marked).${extension}` : `${base}.${extension}`;
}
