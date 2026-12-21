/**
 * Storage Access Framework picker (Android).
 *
 * DOCURA asks for no storage permission: the system picker returns a per-file
 * content:// URI that the app can read, and the user can revoke it at any time.
 *
 * This uses @react-native-documents/picker, the maintained successor to
 * react-native-document-picker. The older package subclasses
 * com.facebook.react.bridge.GuardedResultAsyncTask, which React Native removed, so it cannot
 * compile against RN 0.89 at all.
 */
import { keepLocalCopy, pick, types, errorCodes, isErrorWithCode } from '@react-native-documents/picker';

export type PickedFile = { uri: string; name: string; sizeBytes: number };

export const pickerAvailable = true;

export async function pickDocuments(): Promise<PickedFile[]> {
  let picked;
  try {
    picked = await pick({
      allowMultiSelection: true,
      type: [
        types.pdf,
        types.doc,
        types.docx,
        types.ppt,
        types.pptx,
        types.xls,
        types.xlsx,
        types.plainText,
        types.csv,
        types.images,
      ],
    });
  } catch (error) {
    // The picker reports a cancel as an error; that is not something the user should see.
    if (isErrorWithCode(error) && error.code === errorCodes.OPERATION_CANCELED) return [];
    throw error;
  }

  if (picked.length === 0) return [];

  // The app reads the copy, never the picked URI: a content:// URI can lose its grant, and a
  // virtual file (a Google Doc) has no bytes behind it until it is exported.
  const [first, ...rest] = picked;
  if (!first) return [];
  const copies = await keepLocalCopy({
    files: [
      { uri: first.uri, fileName: first.name ?? 'document' },
      ...rest.map((file) => ({ uri: file.uri, fileName: file.name ?? 'document' })),
    ],
    destination: 'cachesDirectory',
  });

  return picked.map((file, index) => {
    const copy = copies[index];
    const localUri = copy && copy.status === 'success' ? copy.localUri : file.uri;
    return {
      uri: localUri,
      name: file.name ?? 'document',
      sizeBytes: file.size ?? 0,
    };
  });
}
