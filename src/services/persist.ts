/**
 * Tiny synchronous key/value store used for settings.
 *
 * MMKV on device (fast, synchronous, no bridge round-trip), localStorage in the
 * web preview, and an in-memory map as the last resort so nothing ever throws.
 */
import { Platform } from 'react-native';

export type KeyValueStore = {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
  kind: 'mmkv' | 'localStorage' | 'memory';
};

function memoryStore(): KeyValueStore {
  const map = new Map<string, string>();
  return {
    get: (k) => map.get(k) ?? null,
    set: (k, v) => void map.set(k, v),
    remove: (k) => void map.delete(k),
    kind: 'memory',
  };
}

function webStore(): KeyValueStore {
  try {
    const ls = globalThis.localStorage;
    if (!ls) return memoryStore();
    return {
      get: (k) => ls.getItem(k),
      set: (k, v) => ls.setItem(k, v),
      remove: (k) => ls.removeItem(k),
      kind: 'localStorage',
    };
  } catch {
    return memoryStore();
  }
}

function nativeStore(): KeyValueStore {
  try {
    // Required lazily: the native module does not exist in the web preview.
    const mod = require('react-native-mmkv') as {
      MMKV: new (config: { id: string }) => { getString(k: string): string | undefined; set(k: string, v: string): void; delete(k: string): void };
    };
    const mmkv = new mod.MMKV({ id: 'docura.settings' });
    return {
      get: (k) => mmkv.getString(k) ?? null,
      set: (k, v) => mmkv.set(k, v),
      remove: (k) => mmkv.delete(k),
      kind: 'mmkv',
    };
  } catch {
    return memoryStore();
  }
}

export const appStore: KeyValueStore = Platform.OS === 'web' ? webStore() : nativeStore();
