import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, View } from 'react-native';
import { useI18n, useTheme } from '../design/ThemeProvider';
import { useInsets } from '../design/insets';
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

/**
 * The pill behind the selected destination. It springs into place instead of appearing, which is
 * the one bit of motion in the tab bar: the surface reacts, the layout does not jump.
 */
function TabPill() {
  const theme = useTheme();
  const barHeight = TAB_BAR_HEIGHT;
  const enter = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(enter, { toValue: 1, useNativeDriver: true, damping: 16, stiffness: 220, mass: 0.8 }).start();
  }, [enter]);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: 0,
        bottom: 0,
        left: 0,
        right: 0,
        opacity: enter,
        transform: [{ scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) }],
      }}
    >
      <Glass
        cornerRadius={(barHeight - 8) / 2}
        intensity="chip"
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          left: 0,
          right: 0,
          ...(theme.scheme === 'light'
            ? { shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } }
            : {}),
        }}
      />
    </Animated.View>
  );
}

/**
 * Floating Liquid Glass tab bar.
 *
 * A detached capsule holding five destinations, with the selected one lifted into
 * its own inner glass pill, plus a separate circular glass action beside it. The circle adds a
 * document: search moved into the home screen, where the field already was.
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
        <View style={{ flexDirection: theme.row, flex: 1, padding: 4 }}>
          {TABS.map((tab) => {
            const isActive = tab.key === active;
            const color = isActive ? theme.colors.accent : theme.colors.textSecondary;
            return (
              <Pressable
                key={tab.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: isActive }}
                accessibilityLabel={t(tab.labelKey)}
                onPress={() => onSelect(tab.key)}
                style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
              >
                {isActive ? <TabPill /> : null}
                <View style={{ alignItems: 'center', justifyContent: 'center' }}>
                  <Icon
                    name={tab.icon}
                    size={21}
                    color={color}
                    strokeWidth={isActive ? 2.1 : 1.8}
                    filled={isActive && tab.key === 'favorites'}
                  />
                  <Text
                    numberOfLines={1}
                    style={{
                      fontSize: 12,
                      lineHeight: 14,
                      marginTop: 2,
                      color,
                      fontWeight: isActive ? '600' : '500',
                      letterSpacing: theme.isRTL ? 0 : 0.1,
                    }}
                  >
                    {t(tab.labelKey)}
                  </Text>
                </View>
              </Pressable>
            );
          })}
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
            accessibilityRole="button"
            accessibilityLabel={t('home.import')}
            style={{ width: actionSize, height: actionSize, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="plus" size={23} color={theme.colors.textPrimary} strokeWidth={2.2} />
          </Pressable>
        </Glass>
      ) : null}
    </View>
  );
}
