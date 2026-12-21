import React from 'react';
import { Pressable, View } from 'react-native';
import { useTheme } from '../design/ThemeProvider';
import { Text } from './Text';
import { Icon } from './Icon';

export function SectionHeader({ title, actionLabel, onAction }: { title: string; actionLabel?: string; onAction?: () => void }) {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: theme.row,
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: theme.spacing.xxl,
        marginBottom: theme.spacing.lg,
      }}
    >
      <Text variant="title3">{title}</Text>
      {actionLabel ? (
        <Pressable onPress={onAction} hitSlop={theme.hitSlop} style={{ flexDirection: theme.row, alignItems: 'center' }}>
          <Text variant="subhead" color="accent" style={{ fontWeight: '500' }}>
            {actionLabel}
          </Text>
          <View style={{ marginStart: 2, transform: [{ scaleX: theme.isRTL ? -1 : 1 }] }}>
            <Icon name="chevronRight" size={13} color={theme.colors.accent} strokeWidth={2.4} />
          </View>
        </Pressable>
      ) : null}
    </View>
  );
}

export function GroupLabel({ children }: { children: string }) {
  const theme = useTheme();
  return (
    <Text
      variant="footnote"
      color="secondary"
      style={{
        textTransform: 'uppercase',
        letterSpacing: theme.isRTL ? 0 : 0.6,
        paddingHorizontal: theme.spacing.xxl + 4,
        marginBottom: theme.spacing.sm,
        marginTop: theme.spacing.xxl,
        fontWeight: '600',
      }}
    >
      {children}
    </Text>
  );
}
