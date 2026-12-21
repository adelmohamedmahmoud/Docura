import React, { useMemo, useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { useI18n, useTheme } from '../design/ThemeProvider';
import { Text } from './Text';
import { Icon } from './Icon';
import { Sheet } from './Sheet';
import { formatBytes } from '../services/format';
import { planCompressToTarget } from '../services/pdfToolkit';
import type { CompressOutcome } from '../services/compressRunner';

/**
 * Compress-to-target sheet.
 *
 * The user picks a target the way they think about it ("half the size", "under 2 MB"),
 * and the planner turns that into the quality to try. The sheet shows what the planner
 * expects and says plainly when a target is under the readable floor, so nobody waits
 * for a result that cannot happen. The runner then measures the real file and steps down.
 */
export type CompressSheetProps = {
  fileName: string;
  currentBytes: number;
  onCancel: () => void;
  onRun: (targetBytes: number) => void;
  /** The measured outcome, once the engine has run. */
  outcome?: CompressOutcome | null;
};

type Preset = { id: 'half' | 'third' | 'mb1' | 'mb2'; bytes: (current: number) => number };

const PRESETS: Preset[] = [
  { id: 'half', bytes: (current) => Math.round(current * 0.5) },
  { id: 'third', bytes: (current) => Math.round(current * 0.33) },
  { id: 'mb1', bytes: () => 1_000_000 },
  { id: 'mb2', bytes: () => 2_000_000 },
];

export function CompressSheet({ fileName, currentBytes, onCancel, onRun, outcome = null }: CompressSheetProps) {
  const theme = useTheme();
  const { t, n } = useI18n();
  const [preset, setPreset] = useState<Preset['id']>('half');

  const targetBytes = useMemo(() => {
    const found = PRESETS.find((entry) => entry.id === preset) ?? PRESETS[0]!;
    return Math.min(currentBytes - 1, found.bytes(currentBytes));
  }, [preset, currentBytes]);

  const plan = useMemo(() => planCompressToTarget(currentBytes, targetBytes), [currentBytes, targetBytes]);
  const usable = targetBytes > 0 && plan.achievable;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
      <Sheet
        title={t('compress.title')}
        subtitle={`${fileName} · ${formatBytes(currentBytes, theme.language)}`}
        onCancel={onCancel}
        actions={
          outcome ? (
            <Pressable
              onPress={onCancel}
              accessibilityLabel={t('common.done')}
              style={{
                minHeight: theme.control.md,
                justifyContent: 'center',
                paddingVertical: theme.spacing.sm,
                paddingHorizontal: theme.spacing.xl,
                borderRadius: theme.radius.pill,
                backgroundColor: theme.colors.accent,
                outlineStyle: 'none',
              } as any}
            >
              <Text variant="callout" style={{ color: '#FFFFFF', fontWeight: '600' }}>
                {t('common.done')}
              </Text>
            </Pressable>
          ) : (
            <Pressable
              disabled={!usable}
              onPress={() => onRun(targetBytes)}
              accessibilityLabel={t('compress.run')}
              accessibilityState={{ disabled: !usable }}
              style={{
                minHeight: theme.control.md,
                justifyContent: 'center',
                paddingVertical: theme.spacing.sm,
                paddingHorizontal: theme.spacing.xl,
                borderRadius: theme.radius.pill,
                backgroundColor: usable ? theme.colors.accent : theme.colors.fill,
                outlineStyle: 'none',
              } as any}
            >
              <Text variant="callout" style={{ color: usable ? '#FFFFFF' : theme.colors.textSecondary, fontWeight: '600' }}>
                {t('compress.run')}
              </Text>
            </Pressable>
          )
        }
      >
        {outcome ? (
          <View
            style={{
              marginTop: theme.spacing.lg,
              padding: theme.spacing.lg,
              borderRadius: theme.radius.sm,
              backgroundColor: theme.colors.fill,
            }}
          >
            <View style={{ flexDirection: theme.row, alignItems: 'center' }}>
              <Icon
                name={outcome.status === 'met' ? 'check' : 'info'}
                size={16}
                color={outcome.status === 'met' ? theme.colors.success : theme.colors.error}
                strokeWidth={2.2}
              />
              <Text variant="callout" style={{ marginStart: theme.spacing.sm, fontWeight: '600' }}>
                {outcome.status === 'met' ? t('compress.result.met') : outcome.status === 'best-effort' ? t('compress.result.short') : t('compress.result.failed')}
              </Text>
            </View>
            <Text variant="footnote" color="secondary" style={{ marginTop: 6 }}>
              {outcome.status === 'met'
                ? t('compress.result.metBody')
                    .replace('{size}', formatBytes(outcome.sizeBytes, theme.language))
                    .replace('{quality}', n(Math.round(outcome.quality * 100)))
                : outcome.status === 'best-effort'
                  ? t('compress.result.shortBody')
                      .replace('{size}', formatBytes(outcome.sizeBytes, theme.language))
                      .replace('{over}', formatBytes(outcome.shortfallBytes, theme.language))
                  : t('compress.result.failedBody')}
            </Text>
          </View>
        ) : (
        <View style={{ flexDirection: theme.row, flexWrap: 'wrap', gap: theme.spacing.sm, marginTop: theme.spacing.lg }}>
          {PRESETS.map((entry) => {
            const selected = preset === entry.id;
            const bytes = entry.bytes(currentBytes);
            const disabled = bytes >= currentBytes || bytes <= 0;
            return (
              <Pressable
                key={entry.id}
                disabled={disabled}
                onPress={() => setPreset(entry.id)}
                accessibilityLabel={t(('compress.preset.' + entry.id) as any)}
                accessibilityState={{ selected, disabled }}
                style={{
                  paddingHorizontal: theme.spacing.lg,
                  paddingVertical: theme.spacing.sm,
                  borderRadius: theme.radius.pill,
                  backgroundColor: selected ? theme.colors.accent : theme.colors.fill,
                  opacity: disabled ? 0.4 : 1,
                  // Web focus ring looks like a border on a chip; touch has no focus state.
                  outlineStyle: 'none',
                } as any}
              >
                <Text variant="footnote" style={{ color: selected ? '#FFFFFF' : theme.colors.textPrimary, fontWeight: '500' }}>
                  {t(('compress.preset.' + entry.id) as any)}
                </Text>
              </Pressable>
            );
          })}
        </View>
        )}

        {outcome ? null : (
        <View
          style={{
            marginTop: theme.spacing.lg,
            padding: theme.spacing.lg,
            borderRadius: theme.radius.sm,
            backgroundColor: theme.colors.fill,
          }}
        >
          <View style={{ flexDirection: theme.row, justifyContent: 'space-between' }}>
            <Text variant="caption1" color="secondary">
              {t('compress.target')}
            </Text>
            <Text variant="caption1" style={{ fontWeight: '600' }}>
              {formatBytes(targetBytes, theme.language)}
            </Text>
          </View>
          <View style={{ flexDirection: theme.row, justifyContent: 'space-between', marginTop: 4 }}>
            <Text variant="caption1" color="secondary">
              {t('compress.quality')}
            </Text>
            <Text variant="caption1" style={{ fontWeight: '600' }}>
              {n(Math.round(plan.quality * 100))}%
            </Text>
          </View>
          <Text variant="caption2" color={usable ? 'tertiary' : 'error'} style={{ marginTop: 6 }}>
            {usable ? t('compress.note.ok') : plan.note}
          </Text>
        </View>
        )}

      </Sheet>
    </Modal>
  );
}
