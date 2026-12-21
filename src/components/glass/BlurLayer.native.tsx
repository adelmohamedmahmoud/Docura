import React from 'react';
import { StyleSheet } from 'react-native';
import { BlurView } from '@react-native-community/blur';

/**
 * Android implementation. `@react-native-community/blur` uses RenderEffect on API 31+
 * and falls back to a downscaled snapshot below that — which is why Adaptive mode
 * refuses blur under API 31 (see design/glass.ts).
 */
export function BlurLayer({ radius, scheme }: { radius: number; saturation: number; scheme: 'light' | 'dark' }) {
  return (
    <BlurView
      style={StyleSheet.absoluteFill}
      blurType={scheme === 'dark' ? 'dark' : 'light'}
      blurAmount={Math.min(radius, 25)}
      reducedTransparencyFallbackColor={scheme === 'dark' ? '#1C1C1E' : '#FFFFFF'}
    />
  );
}
