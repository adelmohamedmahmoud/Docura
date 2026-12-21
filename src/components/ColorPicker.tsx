import React, { useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, TextInput, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useI18n, useTheme } from '../design/ThemeProvider';
import { Text } from './Text';
import { Icon } from './Icon';
import { addRecentColour, contrastOn, hexToHsv, hsvToHex, normaliseHex } from '../services/color';

/**
 * Annotation colour picker.
 *
 * A saturation/value surface plus a brightness ramp, a hex field that rejects what it
 * cannot parse instead of storing it, and recently used colours so a colour chosen
 * once is one tap away. Layout follows the theme's row direction, so it reads the same
 * in Arabic and English.
 */
export function ColorPicker({
  value,
  recent,
  onChange,
  onClose,
}: {
  value: string;
  recent: string[];
  onChange: (hex: string) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const { t } = useI18n();
  const initial = useMemo(() => hexToHsv(value) ?? { h: 48, s: 0.95, v: 1 }, [value]);
  const [hsv, setHsv] = useState(initial);
  const [hexDraft, setHexDraft] = useState(value.toUpperCase());
  const [hexError, setHexError] = useState(false);
  const [width, setWidth] = useState(0);

  const hueHex = hsvToHex({ h: hsv.h, s: 1, v: 1 });
  const current = hsvToHex(hsv);

  const commit = (next: { h: number; s: number; v: number }) => {
    setHsv(next);
    const hex = hsvToHex(next);
    setHexDraft(hex);
    setHexError(false);
    onChange(hex);
  };

  const handleSurface = (x: number, y: number) => {
    if (width === 0) return;
    commit({
      h: hsv.h,
      s: Math.min(1, Math.max(0, x / width)),
      v: 1 - Math.min(1, Math.max(0, y / 150)),
    });
  };

  const handleBrightness = (x: number) => {
    if (width === 0) return;
    commit({ h: hsv.h, s: hsv.s, v: Math.min(1, Math.max(0, x / width)) });
  };

  const surfaceResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (event) => handleSurface(event.nativeEvent.locationX, event.nativeEvent.locationY),
      onPanResponderMove: (event) => handleSurface(event.nativeEvent.locationX, event.nativeEvent.locationY),
    }),
  ).current;

  const brightnessResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (event) => handleBrightness(event.nativeEvent.locationX),
      onPanResponderMove: (event) => handleBrightness(event.nativeEvent.locationX),
    }),
  ).current;

  const applyHex = (raw: string) => {
    setHexDraft(raw);
    const normalised = normaliseHex(raw);
    if (!normalised) {
      setHexError(raw.trim().length > 0);
      return;
    }
    const next = hexToHsv(normalised);
    if (!next) return;
    setHexError(false);
    setHsv(next);
    onChange(normalised);
  };

  return (
    <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, justifyContent: 'flex-end' }}>
      <Pressable
        onPress={onClose}
        style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: theme.colors.scrim, opacity: 0.35 }}
      />
      <View
        style={{
          margin: theme.spacing.lg,
          padding: theme.spacing.xxl,
          marginBottom: theme.spacing.giant,
          borderRadius: theme.radius.sheet,
          backgroundColor: theme.colors.surfacePrimary,
          borderWidth: 1,
          borderColor: theme.colors.separator,
          ...(theme.scheme === 'light'
            ? { shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 30, shadowOffset: { width: 0, height: 12 } }
            : {}),
        }}
      >
        <View style={{ flexDirection: theme.row, alignItems: 'center', justifyContent: 'space-between', marginBottom: theme.spacing.lg }}>
          <Text variant="headline">{t('picker.title')}</Text>
          <View style={{ flexDirection: theme.row, alignItems: 'center', gap: theme.spacing.md }}>
            <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: current, borderWidth: 1, borderColor: theme.colors.separator }} />
            <Pressable onPress={onClose} accessibilityLabel={t('common.done')} style={{ padding: 4 }}>
              <Icon name="check" size={20} color={theme.colors.accent} strokeWidth={2.4} />
            </Pressable>
          </View>
        </View>

        <View
          onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
          style={{ height: 150, borderRadius: theme.radius.md, overflow: 'hidden' }}
          {...surfaceResponder.panHandlers}
        >
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id="docura-sat" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor="#FFFFFF" stopOpacity="1" />
                <Stop offset="1" stopColor={hueHex} stopOpacity="1" />
              </LinearGradient>
              <LinearGradient id="docura-val" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#000000" stopOpacity="0" />
                <Stop offset="1" stopColor="#000000" stopOpacity="1" />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#docura-sat)" />
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#docura-val)" />
          </Svg>
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: Math.max(0, Math.min(width - 18, hsv.s * width - 9)),
              top: Math.max(0, Math.min(132, (1 - hsv.v) * 150 - 9)),
              width: 18,
              height: 18,
              borderRadius: 9,
              borderWidth: 2.5,
              borderColor: '#FFFFFF',
              backgroundColor: current,
              shadowColor: '#000',
              shadowOpacity: 0.3,
              shadowRadius: 3,
            }}
          />
        </View>

        <View style={{ height: 34, justifyContent: 'center', marginTop: theme.spacing.md }} {...brightnessResponder.panHandlers}>
          <View style={{ height: 10, borderRadius: 5, overflow: 'hidden' }}>
            <Svg width="100%" height="100%">
              <Defs>
                <LinearGradient id="docura-bright" x1="0" y1="0" x2="1" y2="0">
                  <Stop offset="0" stopColor="#000000" stopOpacity="1" />
                  <Stop offset="1" stopColor={hueHex} stopOpacity="1" />
                </LinearGradient>
              </Defs>
              <Rect x="0" y="0" width="100%" height="100%" fill="url(#docura-bright)" />
            </Svg>
          </View>
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: Math.max(0, Math.min(width - 20, hsv.v * width - 10)),
              width: 20,
              height: 20,
              borderRadius: 10,
              borderWidth: 2,
              borderColor: theme.colors.surfacePrimary,
              backgroundColor: current,
              shadowColor: '#000',
              shadowOpacity: 0.25,
              shadowRadius: 3,
            }}
          />
        </View>

        <View style={{ flexDirection: theme.row, alignItems: 'center', marginTop: theme.spacing.md }}>
          <Text variant="footnote" color="secondary" style={{ width: 44 }}>
            HEX
          </Text>
          <View
            style={{
              flex: 1,
              flexDirection: theme.row,
              alignItems: 'center',
              paddingHorizontal: theme.spacing.lg,
              height: 44,
              borderRadius: theme.radius.sm,
              backgroundColor: theme.colors.fill,
              borderWidth: 1,
              borderColor: hexError ? theme.colors.error : 'transparent',
            }}
          >
          <TextInput
            value={hexDraft}
            onChangeText={applyHex}
            autoCapitalize="characters"
            autoCorrect={false}
            placeholder="#000000"
            placeholderTextColor={theme.colors.textTertiary}
            style={[theme.type.callout, { flex: 1, color: theme.colors.textPrimary, textAlign: theme.textAlign, padding: 0, letterSpacing: 0.5 }]}
          />
          {hexError ? (
            <Text variant="caption2" color="error" style={{ marginStart: theme.spacing.sm }}>
              {t('picker.invalid')}
            </Text>
          ) : null}
          </View>
        </View>

        {recent.length > 0 ? (
          <View style={{ flexDirection: theme.row, alignItems: 'center', marginTop: theme.spacing.lg, gap: theme.spacing.md }}>
            <Text variant="caption1" color="secondary" style={{ marginEnd: theme.spacing.xs }}>
              {t('picker.recent')}
            </Text>
            {recent.slice(0, 7).map((colour) => (
              <Pressable
                key={colour}
                onPress={() => {
                  const next = hexToHsv(colour);
                  if (next) {
                    setHsv(next);
                    setHexDraft(colour);
                    setHexError(false);
                    onChange(colour);
                  }
                }}
                accessibilityLabel={colour}
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 13,
                  backgroundColor: colour,
                  borderWidth: 2,
                  borderColor: colour === current ? contrastOn(colour) : theme.colors.separator,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {colour === current ? <Icon name="check" size={12} color={contrastOn(colour)} strokeWidth={3} /> : null}
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

export function rememberColour(recent: string[], hex: string): string[] {
  return addRecentColour(recent, hex);
}
