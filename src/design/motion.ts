import { useCallback, useRef } from 'react';
import { Animated } from 'react-native';
import { useSettings } from '../state/settingsStore';

/**
 * The app's motion vocabulary, in one place.
 *
 * Liquid Glass is as much movement as material. A sheet that arrives already still reads as a
 * page change; a selected tab whose pill pops rather than slides breaks the idea that the pill is
 * one object moving under the bar. Three curves cover the app so it moves as one thing instead of
 * every screen inventing its own timing.
 *
 * Reduce motion in Settings does not remove the feedback, it removes the travel: the value jumps
 * to its target, so the state change is still visible without anything moving across the screen.
 */
export const SPRINGS = {
  /** A small object moving inside its track: the tab pill, a segmented control. */
  slide: { damping: 20, stiffness: 220, mass: 0.9 },
  /** A whole surface arriving or leaving: sheets, the pen row. */
  surface: { damping: 19, stiffness: 190, mass: 0.9 },
  /** A press: quick enough to feel like contact, slow enough to be seen. */
  press: { damping: 18, stiffness: 320, mass: 0.6 },
} as const;

export type SpringKind = keyof typeof SPRINGS;

export function useReduceMotion(): boolean {
  return useSettings((s) => s.reduceMotion);
}

/** Drive a value to `to` with the named spring, or jump there when reduce motion is on. */
export function springTo(
  value: Animated.Value,
  to: number,
  kind: SpringKind = 'surface',
  reduceMotion = false,
  useNativeDriver = true,
) {
  if (reduceMotion) {
    value.setValue(to);
    return;
  }
  Animated.spring(value, { toValue: to, useNativeDriver, ...SPRINGS[kind] }).start();
}

/**
 * Press feedback: a small scale and a soft highlight, both springing back on release. Spread the
 * handlers on a Pressable and put `scale` on an Animated.View inside it; `highlight` is an opacity
 * for an overlay, which is what makes the press read as light landing on glass.
 */
export function usePressMotion(scaleTo = 0.96) {
  const reduceMotion = useReduceMotion();
  const value = useRef(new Animated.Value(0)).current;
  const to = useCallback(
    (target: number) => springTo(value, target, 'press', reduceMotion),
    [value, reduceMotion],
  );
  return {
    scale: value.interpolate({ inputRange: [0, 1], outputRange: [1, scaleTo] }),
    highlight: value.interpolate({ inputRange: [0, 1], outputRange: [0, 0.16] }),
    onPressIn: () => to(1),
    onPressOut: () => to(0),
  };
}
