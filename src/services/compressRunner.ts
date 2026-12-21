/**
 * Compression to a target size, run against the real engine.
 *
 * The planner picks a starting quality from a size model, but a model cannot know how a
 * particular PDF will respond — an image-heavy scan and a text-only report behave nothing
 * alike. So the runner measures the file the engine actually produced and adjusts:
 * it re-plans from the measured bytes, steps down while it is over target, and never
 * drops below the readable floor.
 *
 * When the target cannot be reached, it says so and returns the smallest copy it made
 * rather than claiming success. The original file is never touched by any of this.
 */
import { planCompressToTarget, estimateBytes } from './pdfToolkit';

export type CompressAttempt = { quality: number; sizeBytes: number };

export type CompressOutcome =
  | { status: 'met'; path: string; sizeBytes: number; quality: number; attempts: CompressAttempt[] }
  | { status: 'best-effort'; path: string; sizeBytes: number; quality: number; attempts: CompressAttempt[]; shortfallBytes: number }
  | { status: 'failed'; attempts: CompressAttempt[]; reason: string };

export type CompressOptions = {
  currentBytes: number;
  targetBytes: number;
  /** Below this the copy stops being worth keeping. */
  minQuality?: number;
  /** Hard cap on engine calls; each one costs seconds on a large file. */
  maxAttempts?: number;
  compress: (quality: number) => Promise<{ path: string; sizeBytes: number }>;
};

const round2 = (value: number) => Math.round(value * 100) / 100;

export async function compressToTarget(options: CompressOptions): Promise<CompressOutcome> {
  const { currentBytes, targetBytes, compress } = options;
  const minQuality = options.minQuality ?? 0.35;
  const maxAttempts = Math.max(1, options.maxAttempts ?? 4);
  const attempts: CompressAttempt[] = [];

  if (currentBytes <= 0 || targetBytes <= 0) {
    return { status: 'failed', attempts, reason: 'invalid-size' };
  }
  if (currentBytes <= targetBytes) {
    return { status: 'met', path: '', sizeBytes: currentBytes, quality: 1, attempts };
  }

  const estimate = planCompressToTarget(currentBytes, targetBytes, minQuality);
  let quality = Math.max(minQuality, Math.min(1, estimate.quality));
  let best: { path: string; sizeBytes: number; quality: number } | null = null;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    let result: { path: string; sizeBytes: number };
    try {
      result = await compress(quality);
    } catch (error: any) {
      if (best) break;
      return { status: 'failed', attempts, reason: error?.message ?? 'engine-error' };
    }

    attempts.push({ quality, sizeBytes: result.sizeBytes });
    if (!best || result.sizeBytes < best.sizeBytes) {
      best = { path: result.path, sizeBytes: result.sizeBytes, quality };
    }
    if (result.sizeBytes <= targetBytes) {
      return { status: 'met', path: result.path, sizeBytes: result.sizeBytes, quality, attempts };
    }

    // Re-plan from what the engine actually produced: the measured bytes tell us how
    // this document responds, which the model alone cannot know.
    const next = estimateBytes(result.sizeBytes, minQuality) >= targetBytes
      ? quality * 0.75
      : planCompressToTarget(result.sizeBytes, targetBytes, minQuality).quality;
    const stepped = Math.max(minQuality, Math.min(quality - 0.05, next));
    if (stepped >= quality || stepped <= minQuality && quality <= minQuality) {
      if (quality <= minQuality) break;
      quality = minQuality;
    } else {
      quality = round2(stepped);
    }
    if (attempts.length >= maxAttempts) break;
  }

  if (!best) return { status: 'failed', attempts, reason: 'engine-error' };

  return {
    status: 'best-effort',
    path: best.path,
    sizeBytes: best.sizeBytes,
    quality: best.quality,
    attempts,
    shortfallBytes: Math.max(0, best.sizeBytes - targetBytes),
  };
}
