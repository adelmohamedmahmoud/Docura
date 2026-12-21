import React, { createContext, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { buildTheme, type Theme } from './theme';
import { resolveGlass, type DeviceCapability } from './glass';
import { useSettings } from '../state/settingsStore';
import { dictionaries, type StringKey } from '../i18n/strings';

type ThemeContextValue = {
  theme: Theme;
  t: (key: StringKey) => string;
  /** Localised number formatting for the active language. */
  n: (value: number) => string;
  /** The active UI language, for the few phrases whose wording depends on the count. */
  language: 'ar' | 'en';
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const themeMode = useSettings((s) => s.themeMode);
  const glassMode = useSettings((s) => s.glassMode);
  const accent = useSettings((s) => s.accent);
  const language = useSettings((s) => s.language);
  const fontScale = useSettings((s) => s.fontScale);
  const reduceMotion = useSettings((s) => s.reduceMotion);
  const reduceTransparency = useSettings((s) => s.reduceTransparency);
  const batterySaver = useSettings((s) => s.batterySaver);
  const apiLevel = useSettings((s) => s.deviceApiLevel);

  const scheme = themeMode === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : themeMode;

  const value = useMemo<ThemeContextValue>(() => {
    const capability: DeviceCapability = { apiLevel, reduceTransparency, batterySaver, reduceMotion };
    const theme = buildTheme({
      scheme,
      accent,
      language,
      glass: resolveGlass(glassMode, capability),
      fontScale,
    });
    const dict = dictionaries[language];
    const locale = language === 'ar' ? 'ar-EG' : 'en-US';
    return {
      theme,
      t: (key: StringKey) => dict[key],
      n: (value2: number) => {
        try {
          return new Intl.NumberFormat(locale).format(value2);
        } catch {
          return String(value2);
        }
      },
      language,
    };
  }, [scheme, accent, language, glassMode, fontScale, reduceMotion, reduceTransparency, batterySaver, apiLevel]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>');
  return ctx.theme;
}

export function useI18n(): {
  t: (key: StringKey) => string;
  n: (value: number) => string;
  language: 'ar' | 'en';
} {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useI18n must be used inside <ThemeProvider>');
  return { t: ctx.t, n: ctx.n, language: ctx.language };
}
