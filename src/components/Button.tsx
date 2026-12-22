import React from 'react';
import { Animated, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { useTheme } from '../design/ThemeProvider';
import { Text } from './Text';
import { Icon, type IconName } from './Icon';
import { MIN_TOUCH } from '../design/tokens';
import { usePressMotion } from '../design/motion';

type Variant = 'primary' | 'secondary' | 'ghost';

export type ButtonProps = {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  icon?: IconName;
  disabled?: boolean;
  style?: ViewStyle;
  compact?: boolean;
};

export function Button({ label, onPress, variant = 'primary', icon, disabled, style, compact }: ButtonProps) {
  const theme = useTheme();
  const press = usePressMotion(0.97);
  const bg = variant === 'primary' ? theme.colors.accent : variant === 'secondary' ? theme.colors.fill : 'transparent';
  const fg = variant === 'primary' ? theme.colors.onAccent : theme.colors.accent;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={disabled ? undefined : onPress}
      onPressIn={disabled ? undefined : press.onPressIn}
      onPressOut={disabled ? undefined : press.onPressOut}
      style={({ pressed }) => [
        styles.base,
        {
          backgroundColor: bg,
          minHeight: compact ? theme.control.md : theme.control.lg,
          paddingHorizontal: compact ? theme.spacing.xl : theme.spacing.xxl,
          borderRadius: theme.radius.pill,
          opacity: disabled ? 0.4 : pressed ? 0.82 : 1,
          flexDirection: theme.row,
        },
        style,
      ]}
    >
      <Animated.View style={{ flexDirection: theme.row, alignItems: 'center', transform: [{ scale: press.scale }] }}>
      {icon ? (
        <View style={{ marginEnd: theme.spacing.md }}>
          <Icon name={icon} size={compact ? 16 : 18} color={fg} strokeWidth={2} />
        </View>
      ) : null}
      <Text variant={compact ? 'subhead' : 'headline'} style={{ color: fg }}>
        {label}
      </Text>
      </Animated.View>
    </Pressable>
  );
}

export type IconButtonProps = {
  icon: IconName;
  onPress?: () => void;
  label: string;
  color?: string;
  size?: number;
  tone?: 'fill' | 'plain' | 'accent';
  active?: boolean;
};

export function IconButton({ icon, onPress, label, color, size = 20, tone = 'fill', active }: IconButtonProps) {
  const theme = useTheme();
  const bg = tone === 'plain' ? 'transparent' : tone === 'accent' || active ? theme.colors.accentSoft : theme.colors.fill;
  const fg = color ?? (tone === 'accent' || active ? theme.colors.accent : theme.colors.textPrimary);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={theme.hitSlop}
      style={({ pressed }) => ({
        width: theme.control.md,
        height: theme.control.md,
        borderRadius: theme.control.md / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: bg,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Icon name={icon} size={size} color={fg} strokeWidth={1.9} />
    </Pressable>
  );
}

const styles = StyleSheet.create({ base: { alignItems: 'center', justifyContent: 'center' } });
