/**
 * Typed bindings for the scanner and OCR module.
 *
 * Capture itself is ML Kit's document scanner UI: it owns the camera, finds the page
 * edges, corrects perspective and returns pages plus an optional PDF. That is a system
 * surface, so this module hands the intent off and waits for the result — it does not
 * try to reimplement a camera.
 */
import { NativeModules, Platform } from 'react-native';
import { NativeUnavailable } from './nativeToolkit';

function scanner(): any {
  const module = Platform.OS === 'web' ? null : NativeModules.DocuraScanner;
  if (!module) throw new NativeUnavailable('DocuraScanner');
  return module;
}

export const scannerAvailable = (): boolean => Platform.OS !== 'web' && NativeModules.DocuraScanner != null;

export type ScanResult = {
  /** One image per scanned page, in order. */
  pages: string[];
  /** A PDF built by the scanner, when the user asked for one. */
  pdf: string | null;
  pageCount: number;
};

export type OcrResult = { text: string; blockCount: number };

/**
 * Opens the scanner. Resolves with the pages, or with null when the user backs out —
 * cancelling is a normal outcome, not an error.
 */
export async function startScan(): Promise<ScanResult | null> {
  try {
    return await scanner().startScan();
  } catch (error: any) {
    if (error?.code === 'scanner_cancelled') return null;
    throw error;
  }
}

/** `ar` handles embedded Latin words better than the English model handles Arabic. */
export const recogniseText = (imageUri: string, language: 'ar' | 'en' = 'ar'): Promise<OcrResult> =>
  scanner().recogniseText(imageUri, language);

export const saveSearchableText = (documentId: string, pageIndex: number, text: string): Promise<string> =>
  scanner().saveSearchableText(documentId, pageIndex, text);
