/** Stand-in for react-native-mmkv in the web preview: the real module is native-only, and the
 *  preview only needs storage to exist so screens render. */
export class MMKV {
  private data = new Map<string, string>();
  constructor(_config: { id: string }) {}
  getString(key: string): string | undefined {
    return this.data.get(key);
  }
  set(key: string, value: string): void {
    this.data.set(key, value);
  }
  delete(key: string): void {
    this.data.delete(key);
  }
}
