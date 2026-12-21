import React from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useI18n, useTheme } from '../design/ThemeProvider';
import { useInsets } from '../design/insets';
import { Text } from './Text';

/**
 * The app's one bottom sheet.
 *
 * The compress sheet and the reader's save sheet draw through this, so the scrim, the corner
 * radius, the inner padding, the title and the footer land in the same place on every screen.
 * Content taller than the screen scrolls inside the panel instead of running past its bottom
 * edge, which is how the save sheet used to clip its own cancel row.
 */
export type SheetProps = {
  title: string;
  /** A line under the title, for the file the sheet acts on. */
  subtitle?: string;
  children: React.ReactNode;
  onCancel: () => void;
  /** Primary actions, next to the cancel action in the footer. */
  actions?: React.ReactNode;
  cancelLabel?: string;
};

export function Sheet({ title, subtitle, children, onCancel, actions, cancelLabel }: SheetProps) {
  const theme = useTheme();
  const { t } = useI18n();
  const insets = useInsets();
  const { height } = useWindowDimensions();

  return (
    <View
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
        justifyContent: 'flex-end',
        backgroundColor: 'rgba(0,0,0,0.32)',
      }}
    >
      <View
        style={{
          margin: theme.spacing.lg,
          maxHeight: height - insets.top - theme.spacing.xxxl,
          borderRadius: theme.radius.sheet,
          backgroundColor: theme.colors.surfacePrimary,
          borderWidth: 1,
          borderColor: theme.colors.separator,
          overflow: 'hidden',
        }}
      >
        <ScrollView contentContainerStyle={{ padding: theme.spacing.xxl }} showsVerticalScrollIndicator={false}>
          <Text variant="headline">{title}</Text>
          {subtitle ? (
            <Text variant="footnote" color="secondary" numberOfLines={1} style={{ marginTop: theme.spacing.xxs }}>
              {subtitle}
            </Text>
          ) : null}

          <View style={{ marginTop: theme.spacing.lg }}>{children}</View>

          <View
            style={{
              flexDirection: theme.row,
              justifyContent: 'flex-end',
              alignItems: 'center',
              marginTop: theme.spacing.lg,
              gap: theme.spacing.md,
            }}
          >
            <Pressable
              onPress={onCancel}
              accessibilityLabel={cancelLabel ?? t('common.cancel')}
              style={{ minHeight: theme.control.sm, justifyContent: 'center', paddingVertical: theme.spacing.sm, paddingHorizontal: theme.spacing.lg, outlineStyle: 'none' } as any}
            >
              <Text variant="callout" color="secondary">
                {cancelLabel ?? t('common.cancel')}
              </Text>
            </Pressable>
            {actions}
          </View>
        </ScrollView>
      </View>
    </View>
  );
}
