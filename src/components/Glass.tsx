import React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { useTheme } from '../design/ThemeProvider';
import { BlurLayer } from './glass/BlurLayer';

export type GlassProps = {
  children?: React.ReactNode;
  style?: ViewStyle | ViewStyle[];
  cornerRadius?: number;
  intensity?: 'bar' | 'panel' | 'chip';
  bordered?: boolean;
  specular?: boolean;
  pointerEvents?: 'none' | 'box-none' | 'box-only' | 'auto';
};

/**
 * The single glass primitive. When Liquid Glass is unavailable (Standard mode,
 * reduce-transparency, battery saver, or an old device) it degrades to an opaque
 * surface with identical layout — never to a washed-out fake blur.
 */
export function Glass({ children, style, cornerRadius = 0, intensity = 'panel', bordered = true, specular = true, pointerEvents = 'auto' }: GlassProps) {
  const theme = useTheme();
  const glass = theme.glass;
  const tintOpacity = intensity === 'chip' ? Math.max(0.55, glass.tintOpacity) : glass.tintOpacity;

  return (
    <View pointerEvents={pointerEvents} style={[{ borderRadius: cornerRadius, overflow: 'hidden' }, style]}>
      {glass.blurEnabled ? <BlurLayer radius={glass.blurRadius} saturation={glass.saturation} scheme={theme.scheme} /> : null}
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: glass.blurEnabled ? theme.colors.glassTint : theme.colors.surfacePrimary,
            opacity: glass.blurEnabled ? tintOpacity : 1,
          },
        ]}
      />
      {bordered && glass.borderOpacity > 0 ? (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              borderRadius: cornerRadius,
              borderWidth: StyleSheet.hairlineWidth * 2,
              borderColor: theme.colors.glassBorder,
              opacity: glass.borderOpacity,
            },
          ]}
        />
      ) : null}
      {specular && glass.specularOpacity > 0 ? (
        <>
          {/* The lit edge on top and the refracted one underneath: a single highlight reads as a
              flat card, two read as a piece of glass with thickness. */}
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: StyleSheet.hairlineWidth * 2,
              backgroundColor: theme.colors.glassSpecular,
              opacity: glass.specularOpacity,
            }}
          />
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              bottom: 0,
              left: cornerRadius > 0 ? cornerRadius * 0.4 : 0,
              right: cornerRadius > 0 ? cornerRadius * 0.4 : 0,
              height: StyleSheet.hairlineWidth * 2,
              backgroundColor: theme.colors.glassSpecular,
              opacity: glass.specularOpacity * 0.45,
            }}
          />
        </>
      ) : null}
      {children}
    </View>
  );
}
