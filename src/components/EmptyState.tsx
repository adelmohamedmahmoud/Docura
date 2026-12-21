import React from 'react';
import { View } from 'react-native';
import { useTheme } from '../design/ThemeProvider';
import { Text } from './Text';
import { Icon, type IconName } from './Icon';
import { Button } from './Button';

export function EmptyState({
  icon,
  title,
  body,
  actionLabel,
  onAction,
}: {
  icon: IconName;
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingHorizontal: theme.spacing.giant, paddingVertical: theme.spacing.giant }}>
      <View
        style={{
          width: 64,
          height: 64,
          borderRadius: 32,
          backgroundColor: theme.colors.fill,
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: theme.spacing.xl,
        }}
      >
        <Icon name={icon} size={28} color={theme.colors.textSecondary} strokeWidth={1.6} />
      </View>
      <Text variant="headline" center style={{ marginBottom: theme.spacing.xs }}>
        {title}
      </Text>
      <Text variant="subhead" color="secondary" center style={{ maxWidth: 280 }}>
        {body}
      </Text>
      {actionLabel ? (
        <View style={{ marginTop: theme.spacing.xxl }}>
          <Button label={actionLabel} onPress={onAction} variant="secondary" compact />
        </View>
      ) : null}
    </View>
  );
}
