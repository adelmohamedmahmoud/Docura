import React from 'react';
import { View } from 'react-native';
import { useTheme } from '../design/ThemeProvider';
import { Text } from './Text';

export function Avatar({ name, size = 38 }: { name: string; size?: number }) {
  const theme = useTheme();
  const initial = name.trim().charAt(0) || 'D';
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: theme.colors.accentSoft,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: theme.colors.glassBorder,
      }}
    >
      <Text style={{ fontSize: size * 0.42, fontWeight: '600', color: theme.colors.accent }}>{initial}</Text>
    </View>
  );
}
