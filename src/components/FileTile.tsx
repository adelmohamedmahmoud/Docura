import React from 'react';
import { Animated, Pressable, View } from 'react-native';
import { useTheme } from '../design/ThemeProvider';
import { usePressMotion } from '../design/motion';
import { Text } from './Text';
import { Thumbnail, kindColor } from './Thumbnail';
import { Icon } from './Icon';
import { formatBytes, formatRelativeDate, nameWithoutExtension } from '../services/format';
import type { DocumentItem } from '../data/types';

export function FileTile({
  doc,
  width,
  onPress,
  onLongPress,
  selected,
  selectionMode,
}: {
  doc: DocumentItem;
  width: number;
  onPress?: () => void;
  onLongPress?: () => void;
  selected?: boolean;
  selectionMode?: boolean;
}) {
  const theme = useTheme();
  const press = usePressMotion(0.96);

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      delayLongPress={500}
      accessibilityRole="button"
      accessibilityLabel={doc.name}
      style={{ width }}
    >
      {({ pressed }) => (
        <Animated.View style={{ opacity: pressed ? 0.92 : 1, transform: [{ scale: press.scale }] }}>
          <View
            style={{
              borderRadius: theme.radius.md + 2,
              borderWidth: selected ? 2 : 0,
              borderColor: theme.colors.accent,
              padding: selected ? 1 : 3,
            }}
          >
            <Thumbnail kind={doc.kind} doc={doc} size={width - (selected ? 2 : 6)} aspectRatio={0.78} />
            {selectionMode ? (
              <View
                style={{
                  position: 'absolute',
                  top: 8,
                  [theme.isRTL ? 'left' : 'right']: 8,
                  width: 22,
                  height: 22,
                  borderRadius: 11,
                  backgroundColor: selected ? theme.colors.accent : 'rgba(255,255,255,0.85)',
                  borderWidth: selected ? 0 : 1.5,
                  borderColor: theme.colors.separatorStrong,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {selected ? <Icon name="check" size={13} color="#fff" strokeWidth={2.6} /> : null}
              </View>
            ) : null}
          </View>
          <Text variant="footnote" numberOfLines={2} style={{ marginTop: theme.spacing.md, fontWeight: '500' }}>
            {nameWithoutExtension(doc.name)}
          </Text>
          <Text variant="caption2" color="tertiary" numberOfLines={1} style={{ marginTop: 1 }}>
            {doc.sizeBytes > 0 ? formatBytes(doc.sizeBytes, theme.language) : formatRelativeDate(doc.modifiedAt, theme.language)}
          </Text>
        </Animated.View>
      )}
    </Pressable>
  );
}

export function FileRow({
  doc,
  onPress,
  onLongPress,
  selected,
  selectionMode,
  showChevron = false,
}: {
  doc: DocumentItem;
  onPress?: () => void;
  onLongPress?: () => void;
  selected?: boolean;
  selectionMode?: boolean;
  showChevron?: boolean;
}) {
  const theme = useTheme();
  // A scanned page has no size until the file is measured; showing "0 bytes" reads as a bug, so
  // the row falls back to the date alone.
  const meta =
    doc.sizeBytes > 0
      ? `${formatBytes(doc.sizeBytes, theme.language)} · ${formatRelativeDate(doc.modifiedAt, theme.language)}`
      : formatRelativeDate(doc.modifiedAt, theme.language);

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={500}
      accessibilityRole="button"
      accessibilityLabel={doc.name}
      style={({ pressed }) => ({
        flexDirection: theme.row,
        alignItems: 'center',
        paddingHorizontal: theme.spacing.xxl,
        paddingVertical: theme.spacing.lg,
        backgroundColor: pressed ? theme.colors.fill : 'transparent',
      })}
    >
      <View style={{ marginEnd: theme.spacing.lg, flexShrink: 0 }}>
        <Thumbnail kind={doc.kind} doc={doc} size={40} aspectRatio={0.8} compact />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="callout" numberOfLines={1} style={{ fontWeight: '500' }}>
          {nameWithoutExtension(doc.name)}
        </Text>
        <Text variant="caption1" color="secondary" numberOfLines={1} style={{ marginTop: 2 }}>
          {meta}
        </Text>
      </View>
      <View style={{ marginStart: theme.spacing.md, flexDirection: theme.row, alignItems: 'center' }}>
        {doc.favorite && !showChevron ? (
          <View style={{ marginEnd: theme.spacing.sm }}>
            <Icon name="star" size={14} color={kindColor(doc.kind)} filled />
          </View>
        ) : null}
        {selectionMode ? (
          <View
            style={{
              width: 22,
              height: 22,
              borderRadius: 11,
              backgroundColor: selected ? theme.colors.accent : 'transparent',
              borderWidth: 1.5,
              borderColor: selected ? theme.colors.accent : theme.colors.separatorStrong,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {selected ? <Icon name="check" size={13} color="#fff" strokeWidth={2.6} /> : null}
          </View>
        ) : showChevron ? (
          <View style={{ transform: [{ scaleX: theme.isRTL ? -1 : 1 }] }}>
            <Icon name="chevronRight" size={15} color={theme.colors.textTertiary} strokeWidth={2.2} />
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}
