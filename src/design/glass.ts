/**
 * Liquid Glass resolution.
 *
 * Three user-facing modes: Standard (solid, cheapest), Liquid Glass (full blur),
 * Adaptive (blur only where the device can actually afford it). The resolver is
 * pure so it can be unit-tested and previewed without a device.
 */
export type GlassMode = 'standard' | 'liquid' | 'adaptive';

export type DeviceCapability = {
  /** Android API level, or 0 on platforms without one. */
  apiLevel: number;
  /** User preference: Settings → Performance → Reduce transparency. */
  reduceTransparency: boolean;
  /** User preference: battery-friendly mode. */
  batterySaver: boolean;
  /** User preference: reduce motion (also disables the specular sheen animation). */
  reduceMotion: boolean;
};

/** Why a mode resolved the way it did — localisable, unlike the prose `reason`. */
export type GlassReason =
  | 'standard'
  | 'reduceTransparency'
  | 'batteryAdaptive'
  | 'unsupportedApi'
  | 'batteryLiquid'
  | 'full'
  | 'adaptiveEnabled';

export type ResolvedGlass = {
  reasonKey: GlassReason;
  mode: GlassMode;
  /** True when real background blur is used. False means an opaque substitute. */
  blurEnabled: boolean;
  blurRadius: number;
  /** Opacity of the tint layer drawn over the blur. */
  tintOpacity: number;
  /** Opacity of the 0.5px luminous border. */
  borderOpacity: number;
  /** Opacity of the top specular highlight. */
  specularOpacity: number;
  /** Android 12+ RenderEffect saturation boost; 1 means none. */
  saturation: number;
  /** Human-readable reason, surfaced in Settings so the mode is never mysterious. */
  reason: string;
};

/**
 * Android's RenderEffect-backed blur (used by @react-native-community/blur) needs
 * API 31+. Below that the library falls back to a bitmap snapshot that is expensive
 * and blurry on scroll, so Adaptive refuses it there.
 */
export const MIN_BLUR_API = 31;

export function resolveGlass(mode: GlassMode, cap: DeviceCapability): ResolvedGlass {
  const capable = cap.apiLevel >= MIN_BLUR_API;

  if (mode === 'standard') {
    return {
      mode,
      blurEnabled: false,
      blurRadius: 0,
      tintOpacity: 0.96,
      borderOpacity: 0,
      specularOpacity: 0,
      saturation: 1,
      reasonKey: 'standard',
      reason: 'Solid surfaces — no blur, lowest GPU cost.',
    };
  }

  if (cap.reduceTransparency) {
    return {
      mode,
      blurEnabled: false,
      blurRadius: 0,
      tintOpacity: 0.98,
      borderOpacity: 0,
      specularOpacity: 0,
      saturation: 1,
      reasonKey: 'reduceTransparency',
      reason: 'Reduce transparency is on, so glass falls back to solid surfaces.',
    };
  }

  if (mode === 'adaptive' && (!capable || cap.batterySaver)) {
    return {
      mode,
      blurEnabled: false,
      blurRadius: 0,
      tintOpacity: 0.95,
      borderOpacity: 0.35,
      specularOpacity: 0,
      saturation: 1,
      reasonKey: capable ? 'batteryAdaptive' : 'unsupportedApi',
      reason: capable
        ? 'Battery saver is on, so blur is paused.'
        : `This device (API ${cap.apiLevel || 'unknown'}) is below API ${MIN_BLUR_API}, so glass stays solid.`,
    };
  }

  if (mode === 'liquid' && cap.batterySaver) {
    return {
      mode,
      blurEnabled: false,
      blurRadius: 0,
      tintOpacity: 0.94,
      borderOpacity: 0.4,
      specularOpacity: 0.25,
      saturation: 1,
      reasonKey: 'batteryLiquid',
      reason: 'Battery saver is on: blur paused, luminous borders kept.',
    };
  }

  return {
    mode,
    blurEnabled: true,
    blurRadius: 30,
    tintOpacity: 0.55,
    borderOpacity: 0.55,
    specularOpacity: cap.reduceMotion ? 0.3 : 0.45,
    saturation: 1.35,
    reasonKey: mode === 'adaptive' ? 'adaptiveEnabled' : 'full',
    reason: mode === 'adaptive' ? 'Device supports blur; effects enabled.' : 'Full Liquid Glass effects.',
  };
}
