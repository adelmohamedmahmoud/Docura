import React from 'react';
import { Pressable, View } from 'react-native';
import { useTheme } from '../design/ThemeProvider';
import { Text } from './Text';
import { Icon, type IconName } from './Icon';

export function QuickAction({ icon, label, onPress, tint, fluid }: { icon: IconName; label: string; onPress?: () => void; tint?: string; fluid?: boolean }) {
  const theme = useTheme();
  const color = tint ?? theme.colors.accent;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({ alignItems: 'center', width: fluid ? '100%' : 76, opacity: pressed ? 0.65 : 1 })}
    >
      <View
        style={{
          width: 54,
          height: 54,
          borderRadius: 18,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.scheme === 'dark' ? 'rgba(255,255,255,0.07)' : '#FFFFFF',
          borderWidth: 1,
          borderColor: theme.scheme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
          marginBottom: theme.spacing.md,
          ...(theme.scheme === 'light'
            ? { shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } }
            : {}),
        }}
      >
        <Icon name={icon} size={23} color={color} strokeWidth={1.7} />
      </View>
      <Text variant="caption2" center numberOfLines={2} style={{ color: theme.colors.textSecondary, fontWeight: '500' }}>
        {label}
      </Text>
    </Pressable>
  );
}
