import React, { useEffect, useState } from 'react';
import { Animated, Easing, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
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
  const { height: windowHeight } = useWindowDimensions();

  /**
   * The sheet lifts itself over the keyboard.
   *
   * Android is supposed to resize a modal window for the keyboard, and on this phone it does not:
   * the folder dialog stayed exactly where it was while the keyboard covered it, which is what he
   * hit when naming a new folder. So the keyboard is followed here, and the measurement decides
   * which case we are in: if the window did shrink, the system already moved the content and
   * lifting again would leave the sheet floating in a gap.
   */
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [containerHeight, setContainerHeight] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (event) => setKeyboardHeight(event.endCoordinates?.height ?? 0));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const windowShrank = containerHeight > 0 && containerHeight < windowHeight - 24;
  const lift = keyboardHeight > 0 && !windowShrank ? keyboardHeight : 0;

  // The panel springs up as it arrives: a sheet that appears already still reads as a page
  // change, while one that settles reads as a surface the user just pulled up.
  const enter = React.useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(enter, {
      toValue: 1,
      useNativeDriver: true,
      damping: 18,
      stiffness: 180,
      mass: 0.9,
    }).start();
  }, [enter]);
  const panelMotion = {
    transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) }],
    opacity: enter.interpolate({ inputRange: [0, 1], outputRange: [0, 1] }),
  };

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
          onLayout={(event) => setContainerHeight(event.nativeEvent.layout.height)}
          style={{
            flex: 1,
            justifyContent: 'flex-end',
            paddingTop: insets.top + theme.spacing.lg,
            paddingBottom: lift,
            backgroundColor: 'rgba(0,0,0,0.32)',
          }}
        >
          <Animated.View
            style={[{
              margin: theme.spacing.lg,
              marginTop: 0,
              flexShrink: 1,
              maxHeight: '100%',
              borderRadius: theme.radius.sheet,
              backgroundColor: theme.colors.surfacePrimary,
              borderWidth: 1,
              borderColor: theme.colors.separator,
              overflow: 'hidden',
            }, panelMotion]}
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
          </Animated.View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
