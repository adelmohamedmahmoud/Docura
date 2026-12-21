/**
 * DOCURA design tokens — the single source of truth for colour, type, space and shape.
 * Values follow the DOCURA specification exactly; nothing here is derived at runtime
 * except the language-dependent font family and the accent override.
 */
import { Platform } from 'react-native';

export type ColorScheme = 'light' | 'dark';

/** Base palette, exactly as specified in the product brief. */
export const palette = {
  light: {
    background: '#F5F5F7',
    surfacePrimary: '#FFFFFF',
    surfaceSecondary: '#F0F0F2',
    textPrimary: '#1D1D1F',
    textSecondary: '#86868B',
    accent: '#007AFF',
    separator: '#D2D2D7',
  },
  dark: {
    background: '#000000',
    surfacePrimary: '#1C1C1E',
    surfaceSecondary: '#2C2C2E',
    textPrimary: '#F5F5F7',
    textSecondary: '#98989D',
    accent: '#0A84FF',
    separator: '#38383A',
  },
} as const;

/** Semantic state colours (Apple system colours, light / dark variants). */
export const semantic = {
  light: {
    success: '#248A3D',
    warning: '#B25000',
    error: '#D70015',
    info: '#0071E3',
  },
  dark: {
    success: '#30D158',
    warning: '#FFD60A',
    error: '#FF453A',
    info: '#64D2FF',
  },
} as const;

/** Accent choices. Blue is the default; the rest are opt-in personalisation. */
export const accents = {
  blue: { light: '#007AFF', dark: '#0A84FF' },
  purple: { light: '#6E5AE0', dark: '#9B8CFF' },
  teal: { light: '#0A7C7C', dark: '#40C8C8' },
  green: { light: '#248A3D', dark: '#30D158' },
  orange: { light: '#C2410C', dark: '#FF9F0A' },
  pink: { light: '#C2185B', dark: '#FF6482' },
  graphite: { light: '#48484A', dark: '#AEAEB2' },
} as const;

export type AccentName = keyof typeof accents;

/** 4-pt based spacing scale. */
export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 6,
  md: 8,
  lg: 12,
  xl: 16,
  xxl: 20,
  xxxl: 24,
  huge: 32,
  giant: 40,
  colossal: 48,
  mega: 64,
} as const;

export type SpacingToken = keyof typeof spacing;

/** Corner radii. `pill` for fully rounded controls. */
export const radius = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 18,
  xl: 22,
  xxl: 28,
  card: 20,
  sheet: 28,
  pill: 999,
} as const;

export type RadiusToken = keyof typeof radius;

export type ControlToken = keyof typeof control;

/**
 * Typographic scale. Sizes and weights are fixed; the family is injected by the
 * theme so Arabic can fall back to a face with correct naskh proportions.
 */
export const typeScale = {
  largeTitle: { size: 34, lineHeight: 40, weight: '700', tracking: -0.6 },
  title1: { size: 28, lineHeight: 34, weight: '700', tracking: -0.5 },
  title2: { size: 22, lineHeight: 28, weight: '700', tracking: -0.35 },
  title3: { size: 20, lineHeight: 25, weight: '600', tracking: -0.25 },
  headline: { size: 17, lineHeight: 22, weight: '600', tracking: -0.2 },
  body: { size: 17, lineHeight: 23, weight: '400', tracking: -0.2 },
  callout: { size: 16, lineHeight: 21, weight: '400', tracking: -0.15 },
  subhead: { size: 15, lineHeight: 20, weight: '400', tracking: -0.1 },
  footnote: { size: 13, lineHeight: 18, weight: '400', tracking: 0 },
  caption1: { size: 12, lineHeight: 16, weight: '400', tracking: 0.05 },
  caption2: { size: 11, lineHeight: 14, weight: '500', tracking: 0.1 },
} as const;

export type TypeVariant = keyof typeof typeScale;

/**
 * Font families. Inter is the licensed-appropriate stand-in for SF Pro on Android;
 * the Arabic face is a naskh-optimised sans so Arabic text keeps its proportions.
 */
export const fontFamilies = {
  // Families match the internal names of the TTFs bundled in assets/fonts, so the
  // same token works on Android and in the web preview.
  latin: Platform.OS === 'web' ? 'Inter, system-ui, -apple-system, sans-serif' : 'Inter',
  arabic: Platform.OS === 'web' ? '"IBM Plex Sans Arabic", "Noto Sans Arabic", system-ui, sans-serif' : 'IBM Plex Sans Arabic',
} as const;

/** Shadow presets. Kept deliberately restrained — Apple uses elevation sparingly. */
export const elevation = {
  none: {},
  card: {
    shadowColor: '#000000',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  raised: {
    shadowColor: '#000000',
    shadowOpacity: 0.1,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 6,
  },
  bar: {
    shadowColor: '#000000',
    shadowOpacity: 0.08,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: -2 },
    elevation: 8,
  },
} as const;

/** Minimum touch target, per the accessibility section of the brief. */
export const hitSlop = { top: 8, bottom: 8, left: 8, right: 8 } as const;
export const MIN_TOUCH = 44;

/**
 * Control heights, so a tap target is the same size everywhere.
 * `sm` is an inline action, `md` the standard button, `lg` a primary full-width action.
 */
export const control = {
  sm: 32,
  md: 40,
  lg: MIN_TOUCH,
} as const;
