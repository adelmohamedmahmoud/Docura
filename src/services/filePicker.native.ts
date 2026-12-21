/**
 * Storage Access Framework picker (Android).
 *
 * DOCURA asks for no storage permission: the system picker returns a per-file
 * content:// URI that the app can read, and the user can revoke it at any time.
 */
import DocumentPicker, { types } from 'react-native-document-picker';

export type PickedFile = { uri: string; name: string; sizeBytes: number };

export const pickerAvailable = true;

export async function pickDocuments(): Promise<PickedFile[]> {
  try {
    const results = await DocumentPicker.pick({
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
      copyTo: 'cachesDirectory',
    });

    return results.map((file) => ({
      uri: file.fileCopyUri ?? file.uri,
      name: file.name ?? 'document',
      sizeBytes: file.size ?? 0,
    }));
  } catch (error) {
    // The picker throws on cancel; that is not an error the user should see.
    if (DocumentPicker.isCancel(error)) return [];
    throw error;
  }
}
