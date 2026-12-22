import React from 'react';
import { Animated, Pressable, View } from 'react-native';
import { useTheme } from '../design/ThemeProvider';
import { usePressMotion } from '../design/motion';
import { Glass } from './Glass';
import { Text } from './Text';
import { Icon, type IconName } from './Icon';

export function QuickAction({ icon, label, onPress, tint, fluid }: { icon: IconName; label: string; onPress?: () => void; tint?: string; fluid?: boolean }) {
  const theme = useTheme();
  const color = tint ?? theme.colors.accent;
  const press = usePressMotion(0.94);

  return (
    <Pressable
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ alignItems: 'center', width: fluid ? '100%' : 76 }}
    >
      <Animated.View
        style={{
          width: 54,
          height: 54,
          marginBottom: theme.spacing.md,
          transform: [{ scale: press.scale }],
        }}
      >
        {/* The tiles are glass too, so they pick up the page behind them instead of sitting on it
            as white squares. */}
        <Glass cornerRadius={18} intensity="panel" style={{ width: 54, height: 54 }}>
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={icon} size={23} color={color} strokeWidth={1.7} />
          </View>
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              borderRadius: 18,
              backgroundColor: '#FFFFFF',
              opacity: press.highlight,
            }}
          />
        </Glass>
      </Animated.View>
      <Text variant="caption2" center numberOfLines={2} style={{ color: theme.colors.textSecondary, fontWeight: '500' }}>
        {label}
      </Text>
    </Pressable>
  );
}
