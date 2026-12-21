import React from 'react';
import { ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { useTheme } from '../design/ThemeProvider';
import { useInsets } from '../design/insets';

export type ScreenProps = {
  children: React.ReactNode;
  /** Set false for screens that manage their own scroll container (e.g. Browse grid). */
  scroll?: boolean;
  contentStyle?: ViewStyle;
  /** Extra room above the tab bar, on top of the bar's own clearance. */
  bottomInset?: number;
};

export function Screen({ children, scroll = true, contentStyle, bottomInset = 0 }: ScreenProps) {
  const theme = useTheme();
  const insets = useInsets();

  if (!scroll) {
    return <View style={[styles.flex, { backgroundColor: theme.colors.background }]}>{children}</View>;
  }

  return (
    <ScrollView
      style={[styles.flex, { backgroundColor: theme.colors.background }]}
      contentContainerStyle={[
        {
          // The tab bar is laid out in flow, so the navigator already reserves its height; this is
          // the screen's own breathing room. The top keeps a floor because a device that reports a
          // zero top inset would otherwise put the first card under the status bar.
          paddingTop: Math.max(insets.top, 24) + 8,
          paddingBottom: theme.spacing.huge + bottomInset,
        },
        contentStyle,
      ]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 } });
