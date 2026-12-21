import React, { useEffect, useState } from 'react';
import { Image, View, type ViewStyle } from 'react-native';
import { useTheme } from '../design/ThemeProvider';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { kindBadge, kindGroup } from '../services/format';
import type { DocumentItem, FileKind } from '../data/types';
import { cachedCover, coverFor } from '../services/coverCache';

const GROUP_COLOR: Record<ReturnType<typeof kindGroup>, string> = {
  pdf: '#FF3B30',
  word: '#0A84FF',
  slides: '#FF9500',
  sheet: '#34C759',
  image: '#AF52DE',
  text: '#8E8E93',
};

const GROUP_ICON: Record<ReturnType<typeof kindGroup>, IconName> = {
  pdf: 'file',
  word: 'file',
  slides: 'slides',
  sheet: 'table',
  image: 'image',
  text: 'text',
};

export type KindGroup = ReturnType<typeof kindGroup>;

export function groupColor(group: KindGroup): string {
  return GROUP_COLOR[group];
}

export function kindColor(kind: FileKind): string {
  return GROUP_COLOR[kindGroup(kind)];
}

export function kindIcon(kind: FileKind): IconName {
  return GROUP_ICON[kindGroup(kind)];
}

/**
 * Document thumbnail.
 *
 * A PDF shows the page it was left on, rendered small and cached, so the card looks like the
 * document and tells the reader where they stopped. Anything else, and any PDF whose page cannot
 * be drawn, keeps the typographic cover DOCURA draws from the file itself, never placeholder art.
 */
export function Thumbnail({
  kind,
  doc,
  size,
  aspectRatio,
  style,
  badge = true,
  compact = false,
}: {
  kind: FileKind;
  /** The document, when the caller has it: that is what makes a real page cover possible. */
  doc?: DocumentItem;
  size?: number;
  aspectRatio?: number;
  style?: ViewStyle;
  badge?: boolean;
  compact?: boolean;
}) {
  const theme = useTheme();
  const accent = kindColor(kind);
  const height = aspectRatio && size ? size / aspectRatio : size;

  const widthPx = Math.round((size ?? 96) * 2);
  const [cover, setCover] = useState<string | null>(() => (doc ? cachedCover(doc, widthPx) : null));

  useEffect(() => {
    if (!doc) return undefined;
    const ready = cachedCover(doc, widthPx);
    if (ready) {
      setCover(ready);
      return undefined;
    }
    let live = true;
    setCover(null);
    void coverFor(doc, widthPx).then((uri) => {
      if (live) setCover(uri);
    });
    return () => {
      live = false;
    };
    // The key carries the page and the size, so a new last page asks for a new cover.
  }, [doc?.id, doc?.uri, doc?.lastPage, widthPx]);

  return (
    <View
      style={[
        {
          width: size,
          height,
          borderRadius: compact ? theme.radius.sm : theme.radius.md,
          backgroundColor: theme.scheme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.9)',
          borderWidth: 1,
          borderColor: theme.scheme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)',
          overflow: 'hidden',
          justifyContent: 'space-between',
        },
        style,
      ]}
    >
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, backgroundColor: accent, opacity: 0.9 }} />
      {cover ? (
        <Image source={{ uri: cover }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} resizeMode="cover" />
      ) : null}
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', opacity: cover ? 0 : 1 }}>
        <Icon name={kindIcon(kind)} size={compact ? 18 : 24} color={accent} strokeWidth={1.5} />
        {compact ? null : (
          <View style={{ position: 'absolute', bottom: 16, left: 14, right: 14, gap: 4, opacity: 0.55 }}>
            {[0.9, 0.72, 0.82, 0.5].map((widthRatio, index) => (
              <View
                key={index}
                style={{
                  height: 2.5,
                  borderRadius: 2,
                  width: `${widthRatio * 100}%`,
                  backgroundColor: accent,
                  opacity: 0.28,
                  alignSelf: 'flex-start',
                }}
              />
            ))}
          </View>
        )}
      </View>
      {badge ? (
        <View style={{ paddingHorizontal: compact ? 5 : 7, paddingBottom: compact ? 4 : 6 }}>
          <Text style={{ color: accent, fontWeight: '700', letterSpacing: 0.3, fontSize: compact ? 8 : 9 }}>{kindBadge(kind)}</Text>
        </View>
      ) : null}
    </View>
  );
}
