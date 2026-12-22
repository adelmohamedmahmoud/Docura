import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, View } from 'react-native';
import { useI18n, useTheme } from '../design/ThemeProvider';
import { useInsets } from '../design/insets';
import { springTo, usePressMotion, useReduceMotion } from '../design/motion';
import { TAB_BAR_GAP, TAB_BAR_HEIGHT } from '../design/tabBar';
import { Glass } from '../components/Glass';
import { Icon } from '../components/Icon';
import { Text } from '../components/Text';
import type { TabDefinition, TabKey } from './types';

export const TABS: TabDefinition[] = [
  { key: 'home', labelKey: 'tab.home', icon: 'home' },
  { key: 'browse', labelKey: 'tab.browse', icon: 'folder' },
  { key: 'tools', labelKey: 'tab.tools', icon: 'sparkles' },
  { key: 'favorites', labelKey: 'tab.favorites', icon: 'heart' },
  { key: 'settings', labelKey: 'tab.settings', icon: 'gear' },
];

const INNER_PADDING = 4;

/**
 * The pill behind the selected destination.
 *
 * One pill, one position: it slides from the destination it was on to the one just chosen, under
 * the bar, rather than fading out here and in there. That is the whole point of a glass bar — the
 * light under the selected tab is a physical thing that moves — so it is driven by the selected
 * index, not mounted per tab.
 */
function TabPill({ index, slot }: { index: number; slot: number }) {
  const theme = useTheme();
  const reduceMotion = useReduceMotion();
  const position = useRef(new Animated.Value(index)).current;

  useEffect(() => {
    springTo(position, index, 'slide', reduceMotion);
  }, [index, position, reduceMotion]);

  if (slot <= 0) return null;

  const translateX = position.interpolate({
    inputRange: TABS.map((_, i) => i),
    outputRange: TABS.map((_, i) => i * slot),
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: INNER_PADDING,
        bottom: INNER_PADDING,
        left: INNER_PADDING,
        width: slot,
        transform: [{ translateX }],
      }}
    >
      <Glass
        cornerRadius={(TAB_BAR_HEIGHT - INNER_PADDING * 2) / 2}
        intensity="chip"
        pointerEvents="none"
        style={{
          flex: 1,
          ...(theme.scheme === 'light'
            ? { shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } }
            : {}),
        }}
      />
    </Animated.View>
  );
}

/** One destination. The press scales the contents a little and lights them, the way a finger does. */
function TabItem({
  tab,
  active,
  onSelect,
}: {
  tab: TabDefinition;
  active: boolean;
  onSelect: () => void;
}) {
  const theme = useTheme();
  const { t } = useI18n();
  const press = usePressMotion(0.93);
  const color = active ? theme.colors.accent : theme.colors.textSecondary;

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={t(tab.labelKey)}
      onPress={onSelect}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
    >
      <Animated.View style={{ alignItems: 'center', justifyContent: 'center', transform: [{ scale: press.scale }] }}>
        <Icon
          name={tab.icon}
          size={21}
          color={color}
          strokeWidth={active ? 2.1 : 1.8}
          filled={active && tab.key === 'favorites'}
        />
        <Text
          numberOfLines={1}
          style={{
            fontSize: 12,
            lineHeight: 14,
            marginTop: 2,
            color,
            fontWeight: active ? '600' : '500',
            letterSpacing: theme.isRTL ? 0 : 0.1,
          }}
        >
          {t(tab.labelKey)}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

/**
 * Floating Liquid Glass tab bar.
 *
 * A detached capsule holding five destinations, with the selected one lifted into its own inner
 * glass pill, plus a separate circular glass action beside it. The circle adds a document: search
 * moved into the home screen, where the field already was.
 *
 * Sizing decision: at 390pt the capsule keeps 16pt side margins and 10pt to the
 * action circle, which leaves ~58pt per destination — above the 44pt minimum touch
 * target and wide enough for the Arabic labels at 10pt. Five destinations therefore
 * stay in one capsule rather than being folded into a "More" tab.
 */
export function TabBar({
  active,
  onSelect,
  onAdd,
}: {
  active: TabKey;
  onSelect: (key: TabKey) => void;
  /** Adds a document. It used to be search here, but search already lives on the home screen. */
  onAdd?: () => void;
}) {
  const theme = useTheme();
  const { t } = useI18n();
  const insets = useInsets();
  const barHeight = TAB_BAR_HEIGHT;
  const actionSize = 58;
  const [trackWidth, setTrackWidth] = useState(0);
  const add = usePressMotion(0.94);

  const index = Math.max(0, TABS.findIndex((tab) => tab.key === active));
  // The row is reversed in Arabic, so the pill's slot is counted from the other end.
  const slotIndex = theme.isRTL ? TABS.length - 1 - index : index;
  const slot = trackWidth > 0 ? (trackWidth - INNER_PADDING * 2) / TABS.length : 0;

  return (
    <View
      pointerEvents="box-none"
      style={{
        // A layout element, not an overlay. While this was absolutely positioned the navigator
        // reserved no height for it, so every screen scrolled underneath the bar and the search
        // action sat on top of it. In flow, the navigator measures the bar and the screens end
        // above it, on every device.
        paddingHorizontal: theme.spacing.xl,
        paddingBottom: insets.bottom + TAB_BAR_GAP,
        flexDirection: theme.row,
        alignItems: 'center',
        gap: theme.spacing.md,
      }}
    >
      <Glass
        cornerRadius={barHeight / 2}
        intensity="panel"
        style={{
          flex: 1,
          height: barHeight,
          ...(theme.scheme === 'light'
            ? { shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 24, shadowOffset: { width: 0, height: 10 } }
            : {}),
        }}
      >
        <View
          onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}
          style={{ flexDirection: theme.row, flex: 1, padding: INNER_PADDING }}
        >
          <TabPill index={slotIndex} slot={slot} />
          {TABS.map((tab) => (
            <TabItem key={tab.key} tab={tab} active={tab.key === active} onSelect={() => onSelect(tab.key)} />
          ))}
        </View>
      </Glass>

      {onAdd ? (
        <Glass
          cornerRadius={actionSize / 2}
          intensity="panel"
          style={{
            width: actionSize,
            height: actionSize,
            ...(theme.scheme === 'light'
              ? { shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 20, shadowOffset: { width: 0, height: 8 } }
              : {}),
          }}
        >
          <Pressable
            onPress={onAdd}
            onPressIn={add.onPressIn}
            onPressOut={add.onPressOut}
            accessibilityRole="button"
            accessibilityLabel={t('home.import')}
            style={{ width: actionSize, height: actionSize, alignItems: 'center', justifyContent: 'center' }}
          >
            <Animated.View style={{ transform: [{ scale: add.scale }] }}>
              <Icon name="plus" size={23} color={theme.colors.textPrimary} strokeWidth={2.2} />
            </Animated.View>
          </Pressable>
        </Glass>
      ) : null}
    </View>
  );
}
