import { startScan, scannerAvailable } from './nativeScanner';
import { imagesToPdf, toolkitAvailable } from './nativeToolkit';
import { importPickedFiles } from './libraryService';

/**
 * Scanning a document, from the button to a document in the library.
 *
 * The scanner is the system's document scanner: it owns the camera, finds the page edges and
 * corrects perspective. What was missing was the rest of the path — the button on the home
 * screen went to the tools tab and the scanner card there was a label with no action, so the
 * feature looked present and did nothing. This closes it: scan, turn the pages into a PDF when
 * the scanner does not hand one back, and put it in the library.
 */
export type ScanImportResult = { ok: boolean; imported: number; reason?: 'unavailable' | 'no-pdf' | 'failed' };

export async function scanAndImport(name?: string): Promise<ScanImportResult> {
  if (!scannerAvailable()) return { ok: false, imported: 0, reason: 'unavailable' };
  try {
    const scan = await startScan();
    if (!scan) return { ok: true, imported: 0 }; // Cancelling the camera is not a failure.
    let pdf = scan.pdf;
    if (!pdf && scan.pages.length > 0 && toolkitAvailable()) {
      pdf = await imagesToPdf(scan.pages);
    }
    if (!pdf) return { ok: false, imported: 0, reason: 'no-pdf' };
    const stamp = new Date();
    const label = name ?? `Scan ${stamp.toISOString().slice(0, 16).replace('T', ' ')}.pdf`;
    await importPickedFiles([{ uri: pdf, name: label, sizeBytes: 0 }]);
    return { ok: true, imported: 1 };
  } catch (error) {
    console.error('[docura] scan failed', error);
    return { ok: false, imported: 0, reason: 'failed' };
  }
}
