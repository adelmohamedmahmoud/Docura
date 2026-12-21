import React from 'react';
import { Text as RNText, type TextProps as RNTextProps } from 'react-native';
import { useTheme } from '../design/ThemeProvider';
import type { TypeVariant } from '../design/tokens';

export type TextColor = 'primary' | 'secondary' | 'tertiary' | 'accent' | 'onAccent' | 'success' | 'warning' | 'error' | 'info';

export type TextProps = RNTextProps & {
  variant?: TypeVariant;
  color?: TextColor;
  center?: boolean;
  align?: 'start' | 'center' | 'end';
};

const COLOR_TOKENS: Record<TextColor, keyof ReturnType<typeof useTheme>['colors']> = {
  primary: 'textPrimary',
  secondary: 'textSecondary',
  tertiary: 'textTertiary',
  accent: 'accent',
  onAccent: 'onAccent',
  success: 'success',
  warning: 'warning',
  error: 'error',
  info: 'info',
};

export function Text({ variant = 'body', color = 'primary', center, align, style, ...rest }: TextProps) {
  const theme = useTheme();
  const colorValue = theme.colors[COLOR_TOKENS[color]];
  const textAlign = center
    ? 'center'
    : align === 'end'
      ? theme.isRTL
        ? 'left'
        : 'right'
      : align === 'center'
        ? 'center'
        : theme.textAlign;

  return <RNText {...rest} style={[theme.type[variant], { color: colorValue, textAlign }, style]} />;
}
