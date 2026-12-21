import { Platform } from 'react-native';
import { create } from 'zustand';
import { appStore } from '../services/persist';
import type { AccentName } from '../design/tokens';
import type { GlassMode } from '../design/glass';
import type { Language } from '../i18n/strings';

export type ThemeMode = 'system' | 'light' | 'dark';
export type ViewMode = 'grid' | 'list';
export type SortKey = 'date' | 'name' | 'size' | 'type';

export type SettingsState = {
  hydrated: boolean;
  themeMode: ThemeMode;
  glassMode: GlassMode;
  accent: AccentName;
  language: Language;
  fontScale: number;
  reduceMotion: boolean;
  reduceTransparency: boolean;
  batterySaver: boolean;
  rememberLastPosition: boolean;
  defaultSort: SortKey;
  viewMode: ViewMode;
  biometricLock: boolean;
  localOnly: boolean;
  /** Read from Platform.Version at boot; drives Adaptive glass. */
  deviceApiLevel: number;
  /** The folder the user picked for downloads, with its persistable permission. */
  downloadFolder: { uri: string; name: string } | null;

  setDownloadFolder: (folder: { uri: string; name: string } | null) => void;

  setThemeMode: (v: ThemeMode) => void;
  setGlassMode: (v: GlassMode) => void;
  setAccent: (v: AccentName) => void;
  setLanguage: (v: Language) => void;
  setFontScale: (v: number) => void;
  toggle: (key: 'reduceMotion' | 'reduceTransparency' | 'batterySaver' | 'rememberLastPosition' | 'biometricLock' | 'localOnly') => void;
  setDefaultSort: (v: SortKey) => void;
  setViewMode: (v: ViewMode) => void;
  hydrate: () => void;
};

const STORAGE_KEY = 'docura.settings.v1';

type Persisted = Omit<
  SettingsState,
  | 'hydrated'
  | 'setThemeMode'
  | 'setGlassMode'
  | 'setAccent'
  | 'setLanguage'
  | 'setFontScale'
  | 'toggle'
  | 'setDefaultSort'
  | 'setViewMode'
  | 'hydrate'
  | 'deviceApiLevel'
  | 'setDownloadFolder'
>;

export const defaultSettings: Persisted = {
  downloadFolder: null,
  themeMode: 'system',
  glassMode: 'liquid',
  accent: 'blue',
  language: 'ar',
  fontScale: 1,
  reduceMotion: false,
  reduceTransparency: false,
  batterySaver: false,
  rememberLastPosition: true,
  defaultSort: 'date',
  viewMode: 'grid',
  biometricLock: false,
  localOnly: true,
};

function readPersisted(): Partial<Persisted> {
  try {
    const raw = appStore.get(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<Persisted>;
    // Only accept known keys with the right primitive types.
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(defaultSettings) as Array<keyof Persisted>) {
      if (key in parsed && typeof parsed[key] === typeof defaultSettings[key]) {
        out[key] = parsed[key];
      }
    }
    return out as Partial<Persisted>;
  } catch {
    return {};
  }
}

function persist(state: SettingsState) {
  const snapshot: Record<string, unknown> = {};
  for (const key of Object.keys(defaultSettings) as Array<keyof Persisted>) {
    snapshot[key] = state[key];
  }
  try {
    appStore.set(STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Persisting preferences is best-effort; a failure must never break the UI.
  }
}

export const useSettings = create<SettingsState>()((set, get) => {
  const save = () => persist(get());
  return {
    ...defaultSettings,
    hydrated: false,
    deviceApiLevel: Platform.OS === 'android' ? Number(Platform.Version) || 0 : 0,

    setThemeMode: (v) => { set({ themeMode: v }); save(); },
    setGlassMode: (v) => { set({ glassMode: v }); save(); },
    setAccent: (v) => { set({ accent: v }); save(); },
    setLanguage: (v) => { set({ language: v }); save(); },
    setFontScale: (v) => { set({ fontScale: Math.min(1.35, Math.max(0.85, v)) }); save(); },
    toggle: (key) => { set({ [key]: !get()[key] } as Partial<SettingsState>); save(); },
    setDefaultSort: (v) => { set({ defaultSort: v }); save(); },
    setViewMode: (v) => { set({ viewMode: v }); save(); },
    setDownloadFolder: (folder) => { set({ downloadFolder: folder }); save(); },
    hydrate: () => set({ ...readPersisted(), hydrated: true }),
  };
});
