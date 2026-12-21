/**
 * Typed bindings for the native PDF toolkit.
 *
 * Every function checks for the module first and throws `NativeUnavailable` instead of
 * calling into nothing. The UI gates on the same capability registry, so a missing
 * module shows "not available yet" rather than an error the user cannot act on.
 */
import { NativeModules, Platform } from 'react-native';
import type { FlattenOp } from './flatten';

export class NativeUnavailable extends Error {
  constructor(moduleName: string) {
    super(`${moduleName} is not part of this build`);
    this.name = 'NativeUnavailable';
  }
}

function toolkit(): any {
  const module = Platform.OS === 'web' ? null : NativeModules.DocuraToolkit;
  if (!module) throw new NativeUnavailable('DocuraToolkit');
  return module;
}

export type CompressResult = { path: string; sizeBytes: number };
/** Where a downloaded file ended up, as the platform reports it. */
export type SavedFile = { fileName: string; sizeBytes: number; location: string };
export type TextExtract = { text: string; pageCount: number; empty: boolean };

export const toolkitAvailable = (): boolean => Platform.OS !== 'web' && NativeModules.DocuraToolkit != null;

export const merge = (uris: string[]): Promise<string> => toolkit().merge(uris);
export const extractPages = (uri: string, pages: number[]): Promise<string> => toolkit().extractPages(uri, pages);
export const deletePages = (uri: string, pages: number[]): Promise<string> => toolkit().deletePages(uri, pages);
export const rotatePages = (uri: string, pages: number[], degrees: number): Promise<string> =>
  toolkit().rotatePages(uri, pages, degrees);
export const protect = (uri: string, userPassword: string, ownerPassword: string): Promise<string> =>
  toolkit().protect(uri, userPassword, ownerPassword);
export const stamp = (uri: string, watermark: string, addPageNumbers: boolean): Promise<string> =>
  toolkit().stamp(uri, watermark, addPageNumbers);
export const compress = (uri: string, scale: number, quality: number): Promise<CompressResult> =>
  toolkit().compress(uri, scale, quality);
export const imagesToPdf = (uris: string[]): Promise<string> => toolkit().imagesToPdf(uris);
export const textToPdf = (text: string): Promise<string> => toolkit().textToPdf(text);
export const pdfToText = (uri: string): Promise<TextExtract> => toolkit().pdfToText(uri);
export const pdfToImages = (uri: string, scale = 2): Promise<string[]> => toolkit().pdfToImages(uri, scale);
export const pageCount = (uri: string): Promise<number> => toolkit().getPageCount(uri);

/** Hands a finished file to another app through the system share sheet. */
export const shareFile = (path: string, mimeType = 'application/pdf', title = 'DOCURA'): Promise<string> =>
  toolkit().shareFile(path, mimeType, title);

/**
 * Writes a file into the phone's public Downloads collection, without a share sheet.
 * MediaStore on Android 10 and newer, the Downloads directory with storage permission on
 * older versions; the module throws rather than reporting a save it did not make.
 */
export const saveToDownloads = (
  path: string,
  fileName: string,
  mimeType = 'application/pdf',
  treeUri: string | null = null,
): Promise<SavedFile> => toolkit().saveToDownloads(path, fileName, mimeType, treeUri ?? '');

/** Opens the system folder picker and keeps the choice across restarts. */
export const pickDownloadFolder = (): Promise<{ uri: string; name: string }> => toolkit().pickDownloadFolder();

/** True when the stored folder permission is still granted and the folder still exists. */
export const downloadFolderUsable = (treeUri: string): Promise<boolean> =>
  toolkit().downloadFolderUsable(treeUri);

/** Drops the stored folder permission; the destination goes back to Downloads. */
export const forgetDownloadFolder = (treeUri: string): Promise<boolean> =>
  toolkit().forgetDownloadFolder(treeUri);

/** Burns a flatten plan into a new copy; the original file is untouched. */
export const burnAnnotations = (uri: string, ops: FlattenOp[]): Promise<CompressResult> =>
  toolkit().burnAnnotations(uri, JSON.stringify(ops));
