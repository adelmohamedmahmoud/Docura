/**
 * Native capability detection.
 *
 * DOCURA ships every native engine as an optional module. Nothing here is faked:
 * if the module is not registered in the running binary, the UI says so instead of
 * offering a button that cannot work.
 */
import { NativeModules, Platform } from 'react-native';

const MODULES = {
  /** PDFium-backed page renderer + annotation layer (phase 4). */
  pdf: 'DocuraPdf',
  /** LibreOffice-compatible on-device conversion pipeline (phase 6). */
  converter: 'DocuraConverter',
  /** PDFBox-Android page toolkit: merge, split, rotate, compress, flatten, exports (phase 6). */
  toolkit: 'DocuraToolkit',
  /** Camera capture, edge detection, perspective correction, ML Kit OCR (phase 7). */
  scanner: 'DocuraScanner',
  /** Office document parsers for DOCX/PPTX/XLSX preview (phase 5). */
  office: 'DocuraOffice',
} as const;

export type NativeCapability = keyof typeof MODULES;

export function isNativeAvailable(capability: NativeCapability): boolean {
  if (Platform.OS === 'web') return false;
  return NativeModules[MODULES[capability]] != null;
}

export function platformSummary(): { platform: string; apiLevel: number } {
  return {
    platform: Platform.OS,
    apiLevel: Platform.OS === 'android' ? Number(Platform.Version) || 0 : 0,
  };
}
