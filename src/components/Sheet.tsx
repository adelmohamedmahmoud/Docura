import React from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { useI18n, useTheme } from '../design/ThemeProvider';
import { useInsets } from '../design/insets';
import { Text } from './Text';

/**
 * The app's one bottom sheet.
 *
 * The compress sheet, the tools prompt and the reader's save sheet draw through this, so the
 * scrim, the corner radius, the inner padding, the title and the footer land in the same place
 * on every screen. Content taller than the screen scrolls inside the panel instead of running
 * past its bottom edge, which is how the save sheet used to clip its own cancel row.
 *
 * It draws in a Modal, not inside the screen. The floating tab bar is painted by the navigator
 * above screen content, so a sheet laid out inside the screen came out underneath the tab bar,
 * with the bar cutting across the sheet and its actions. A Modal is its own window, above the
 * navigator, so the sheet is on top of the tab bar wherever it is opened from.
 *
 * The keyboard is handled here too: the panel sits above it rather than behind it, and its
 * content scrolls inside itself when there is not enough room left.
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

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onCancel} statusBarTranslucent>
      {/*
        Android needs no keyboard view here: the Modal's own window is created with
        SOFT_INPUT_ADJUST_RESIZE, so it shrinks above the keyboard by itself, and a
        KeyboardAvoidingView on top of that would subtract the keyboard twice and squeeze the
        panel to nothing. iOS does need one, because its modal window does not resize.
      */}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        enabled={Platform.OS === 'ios'}
      >
        <View
          style={{
            flex: 1,
            justifyContent: 'flex-end',
            paddingTop: insets.top + theme.spacing.lg,
            backgroundColor: 'rgba(0,0,0,0.32)',
          }}
        >
          <View
            style={{
              margin: theme.spacing.lg,
              marginTop: 0,
              flexShrink: 1,
              maxHeight: '100%',
              borderRadius: theme.radius.sheet,
              backgroundColor: theme.colors.surfacePrimary,
              borderWidth: 1,
              borderColor: theme.colors.separator,
              overflow: 'hidden',
            }}
          >
            <ScrollView
              contentContainerStyle={{ padding: theme.spacing.xxl }}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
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
      </KeyboardAvoidingView>
    </Modal>
  );
}
