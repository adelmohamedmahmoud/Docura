import React from 'react';
import { StyleSheet, View } from 'react-native';

/**
 * Web/preview implementation of the glass blur: a real CSS backdrop-filter, which is
 * the same physical effect the native BlurView produces on Android 12+.
 */
export function BlurLayer({ radius, saturation }: { radius: number; saturation: number; scheme?: 'light' | 'dark' }) {
  const style = {
    backdropFilter: `blur(${radius}px) saturate(${Math.round(saturation * 100)}%)`,
    WebkitBackdropFilter: `blur(${radius}px) saturate(${Math.round(saturation * 100)}%)`,
  } as unknown as Record<string, string>;

  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, style as never]} />;
}
