import { Platform, type TextStyle, type ViewStyle } from 'react-native';
import {
  accents,
  elevation,
  fontFamilies,
  hitSlop,
  palette,
  control,
  radius,
  semantic,
  spacing,
  typeScale,
  type AccentName,
  type ColorScheme,
  type RadiusToken,
  type SpacingToken,
  type TypeVariant,
} from './tokens';
import type { ResolvedGlass } from './glass';
import type { Language } from '../i18n/strings';

export type ThemeColors = {
  background: string;
  surfacePrimary: string;
  surfaceSecondary: string;
  surfaceElevated: string;
  textPrimary: string;
  textSecondary: string;
  textTertiary: string;
  accent: string;
  accentSoft: string;
  onAccent: string;
  separator: string;
  separatorStrong: string;
  fill: string;
  success: string;
  warning: string;
  error: string;
  info: string;
  scrim: string;
  glassTint: string;
  glassBorder: string;
  glassSpecular: string;
  /** Faint wash behind the top of scrollable screens, so glass has something to refract. */
  ambient: string;
  ambientSecondary: string;
};

export type Theme = {
  scheme: ColorScheme;
  isRTL: boolean;
  language: Language;
  colors: ThemeColors;
  type: Record<TypeVariant, TextStyle>;
  spacing: typeof spacing;
  radius: typeof radius;
  control: typeof control;
  shadow: { card: ViewStyle; raised: ViewStyle; bar: ViewStyle };
  glass: ResolvedGlass;
  hitSlop: typeof hitSlop;
  /** Flex direction helper: 'row-reverse' in Arabic, 'row' in English. */
  row: 'row' | 'row-reverse';
  /** Text alignment for the active language. */
  textAlign: 'left' | 'right';
};

export type ThemeInput = {
  scheme: ColorScheme;
  accent: AccentName;
  language: Language;
  glass: ResolvedGlass;
  fontScale: number;
};

function buildColors(scheme: ColorScheme, accent: AccentName): ThemeColors {
  const base = palette[scheme];
  const state = semantic[scheme];
  const accentColor = accents[accent][scheme];
  const isDark = scheme === 'dark';

  return {
    background: base.background,
    surfacePrimary: base.surfacePrimary,
    surfaceSecondary: base.surfaceSecondary,
    surfaceElevated: isDark ? '#2C2C2E' : '#FFFFFF',
    textPrimary: base.textPrimary,
    textSecondary: base.textSecondary,
    textTertiary: isDark ? '#6C6C70' : '#AEAEB2',
    accent: accentColor,
    accentSoft: hexToRgba(accentColor, isDark ? 0.18 : 0.1),
    onAccent: '#FFFFFF',
    separator: base.separator,
    separatorStrong: isDark ? '#48484A' : '#C6C6CB',
    fill: isDark ? 'rgba(120,120,128,0.24)' : 'rgba(120,120,128,0.12)',
    success: state.success,
    warning: state.warning,
    error: state.error,
    info: state.info,
    scrim: isDark ? 'rgba(0,0,0,0.6)' : 'rgba(0,0,0,0.28)',
    glassTint: isDark ? 'rgba(28,28,30,0.72)' : 'rgba(255,255,255,0.34)',
    glassBorder: isDark ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.7)',
    glassSpecular: isDark ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.85)',
    ambient: isDark ? 'rgba(10,132,255,0.10)' : 'rgba(0,122,255,0.07)',
    ambientSecondary: isDark ? 'rgba(110,90,224,0.10)' : 'rgba(110,90,224,0.06)',
  };
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function buildType(language: Language, fontScale: number): Record<TypeVariant, TextStyle> {
  const family = language === 'ar' ? fontFamilies.arabic : fontFamilies.latin;
  const entries = Object.entries(typeScale) as Array<[TypeVariant, (typeof typeScale)[TypeVariant]]>;
  const out = {} as Record<TypeVariant, TextStyle>;

  for (const [variant, spec] of entries) {
    out[variant] = {
      fontFamily: family,
      fontSize: Math.round(spec.size * fontScale),
      lineHeight: Math.round(spec.lineHeight * fontScale),
      fontWeight: spec.weight as TextStyle['fontWeight'],
      letterSpacing: language === 'ar' ? 0 : spec.tracking,
    };
  }
  return out;
}

export function buildTheme(input: ThemeInput): Theme {
  const isRTL = input.language === 'ar';
  return {
    scheme: input.scheme,
    isRTL,
    language: input.language,
    colors: buildColors(input.scheme, input.accent),
    type: buildType(input.language, input.fontScale),
    spacing,
    radius,
    control,
    shadow: {
      card: input.scheme === 'dark' ? {} : (elevation.card as ViewStyle),
      raised: input.scheme === 'dark' ? {} : (elevation.raised as ViewStyle),
      bar: input.scheme === 'dark' ? {} : (elevation.bar as ViewStyle),
    },
    glass: input.glass,
    hitSlop,
    // On web the document direction already mirrors flex rows; on Android RN does not
    // mirror automatically, so the direction is applied explicitly.
    row: isRTL && Platform.OS !== 'web' ? 'row-reverse' : 'row',
    textAlign: isRTL ? 'right' : 'left',
  };
}

export const spacingToken = (t: SpacingToken) => spacing[t];
export const radiusToken = (r: RadiusToken) => radius[r];
