import React from 'react';
import { Pressable, View } from 'react-native';
import { useTheme } from '../design/ThemeProvider';
import { Text } from './Text';

export type SegmentOption<T extends string> = { value: T; label: string };

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  compact,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (next: T) => void;
  compact?: boolean;
}) {
  const theme = useTheme();

  return (
    <View
      style={{
        flexDirection: theme.row,
        backgroundColor: theme.colors.fill,
        borderRadius: theme.radius.sm + 2,
        padding: 2,
        minHeight: compact ? theme.control.sm - 6 : theme.control.sm,
      }}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            style={{
              flex: 1,
              minHeight: compact ? theme.control.sm - 10 : theme.control.sm - 4,
              paddingVertical: compact ? 5 : 6,
              paddingHorizontal: compact ? 8 : 10,
              borderRadius: theme.radius.sm,
              backgroundColor: selected ? theme.colors.surfacePrimary : 'transparent',
              alignItems: 'center',
              justifyContent: 'center',
              ...(selected && theme.scheme === 'light'
                ? { shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } }
                : {}),
            }}
          >
            <Text variant="footnote" color={selected ? 'primary' : 'secondary'} style={{ fontWeight: selected ? '600' : '500' }} numberOfLines={1}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
