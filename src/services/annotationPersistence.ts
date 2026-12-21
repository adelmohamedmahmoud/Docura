/**
 * Annotation persistence.
 *
 * Annotations are stored as one JSON document per file identity, in the same
 * synchronous key/value store the settings use (MMKV on device, localStorage in the
 * preview). They are small — a few hundred bytes per mark — so a single value per
 * document is simpler and faster than a table, and it follows the identity when the
 * file is renamed or moved.
 */
import type { KeyValueStore } from './persist';
import { deserialiseAnnotations, serialiseAnnotations, type Annotation } from './annotations';

const keyFor = (docKey: string) => `docura.annotations.${docKey}`;

export function saveAnnotations(store: KeyValueStore, docKey: string, annotations: Annotation[]): boolean {
  try {
    if (annotations.length === 0) {
      store.remove(keyFor(docKey));
      return true;
    }
    store.set(keyFor(docKey), serialiseAnnotations(docKey, annotations));
    return true;
  } catch {
    return false;
  }
}

export function loadAnnotations(store: KeyValueStore, docKey: string): Annotation[] {
  const raw = store.get(keyFor(docKey));
  if (!raw) return [];
  const parsed = deserialiseAnnotations(raw);
  return parsed ? parsed.annotations : [];
}

export function clearAnnotations(store: KeyValueStore, docKey: string): void {
  store.remove(keyFor(docKey));
}
