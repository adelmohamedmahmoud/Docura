/**
 * Web/preview stub. There is no Storage Access Framework in a browser, so the
 * preview reports that no picker is available instead of pretending to import.
 */
export type PickedFile = { uri: string; name: string; sizeBytes: number };

export const pickerAvailable = false;

export async function pickDocuments(): Promise<PickedFile[]> {
  return [];
}
