import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useI18n, useTheme } from '../design/ThemeProvider';
import { Screen } from '../components/Screen';
import { Text } from '../components/Text';
import { Icon, type IconName } from '../components/Icon';
import { Glass } from '../components/Glass';
import { GroupLabel } from '../components/SectionHeader';
import { isNativeAvailable, type NativeCapability } from '../services/nativeBridge';
import { useLibrary } from '../state/libraryStore';
import { CompressSheet } from '../components/CompressSheet';
import { compressToTarget, type CompressOutcome } from '../services/compressRunner';
import { compress as engineCompress, toolkitAvailable } from '../services/nativeToolkit';
import { CONVERSIONS, resolveSupport, limitNoteKey, type Conversion } from '../services/conversion';
import type { StringKey } from '../i18n/strings';

type Tool = { key: StringKey; icon: IconName; needs: NativeCapability };

const ORGANIZE: Tool[] = [
  { key: 'tool.merge', icon: 'merge', needs: 'pdf' },
  { key: 'tool.split', icon: 'scissors', needs: 'pdf' },
  { key: 'tool.extractPages', icon: 'copy', needs: 'pdf' },
  { key: 'tool.reorder', icon: 'move', needs: 'pdf' },
  { key: 'tool.deletePages', icon: 'trash', needs: 'pdf' },
  { key: 'tool.rotate', icon: 'rotate', needs: 'pdf' },
];

const OPTIMIZE: Tool[] = [
  { key: 'tool.compress', icon: 'compress', needs: 'pdf' },
  { key: 'tool.metadata', icon: 'info', needs: 'pdf' },
];

const SECURE: Tool[] = [
  { key: 'tool.password', icon: 'lock', needs: 'pdf' },
  { key: 'tool.watermark', icon: 'watermark', needs: 'pdf' },
  { key: 'tool.pageNumbers', icon: 'pageNumber', needs: 'pdf' },
  { key: 'tool.headerFooter', icon: 'text', needs: 'pdf' },
];

const EXTRACT: Tool[] = [
  { key: 'tool.extractText', icon: 'text', needs: 'pdf' },
  { key: 'tool.extractImages', icon: 'image', needs: 'pdf' },
];

const CREATE: Tool[] = [
  { key: 'tool.blankPdf', icon: 'file', needs: 'pdf' },
  { key: 'tool.textToPdf', icon: 'pen', needs: 'pdf' },
  { key: 'tool.imagesToPdf', icon: 'image', needs: 'pdf' },
];

export type ToolsScreenProps = {
  /** Opens the compress sheet on mount; preview harness only. */
  previewCompress?: 'open' | 'met' | 'short' | false;
};

export function ToolsScreen({ previewCompress = false }: ToolsScreenProps) {
  const theme = useTheme();
  const { t } = useI18n();
  const documents = useLibrary((s) => s.documents);
  // `previewCompress={false}` used to open the sheet, because false is not undefined.
  const [compressOpen, setCompressOpen] = useState(Boolean(previewCompress));
  const previewOutcome: CompressOutcome | null =
    previewCompress === 'short'
      ? {
          status: 'best-effort',
          path: 'preview',
          sizeBytes: 7_200_000,
          quality: 0.35,
          attempts: [],
          shortfallBytes: 1_000_000,
        }
      : previewCompress === 'met'
        ? { status: 'met', path: 'preview', sizeBytes: 6_100_000, quality: 0.62, attempts: [] }
        : null;
  const [outcome, setOutcome] = useState<CompressOutcome | null>(previewOutcome);

  // The biggest file in the library is the one worth compressing.
  const heaviest = [...documents].sort((a, b) => b.sizeBytes - a.sizeBytes)[0] ?? null;
  const compressible = heaviest && heaviest.kind === 'pdf' ? heaviest : null;
  const scannerReady = isNativeAvailable('scanner');

  const renderGroup = (label: StringKey, tools: Tool[]) => (
    <View>
      <GroupLabel>{t(label)}</GroupLabel>
      <View style={{ paddingHorizontal: theme.spacing.xxl, flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.md }}>
        {tools.map((tool) => (
          <ToolCard key={tool.key} tool={tool} />
        ))}
      </View>
    </View>
  );

  return (
    <Screen>
      <View style={{ paddingHorizontal: theme.spacing.xxl }}>
        <Text variant="largeTitle">{t('tools.title')}</Text>
      </View>

      <View style={{ paddingHorizontal: theme.spacing.xxl, marginTop: theme.spacing.xxl }}>
        <Pressable
          onPress={() => compressible && setCompressOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={t('compress.title')}
          style={{ opacity: compressible ? 1 : 0.6 }}
        >
          <Glass cornerRadius={theme.radius.card} intensity="panel" style={{ padding: theme.spacing.xxl }}>
            <View style={{ flexDirection: theme.row, alignItems: 'center' }}>
              <View
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 14,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: theme.colors.fill,
                  marginEnd: theme.spacing.lg,
                }}
              >
                <Icon name="compress" size={22} color={theme.colors.textPrimary} strokeWidth={1.9} />
              </View>
              <View style={{ flex: 1 }}>
                <Text variant="headline">{t('compress.title')}</Text>
                <Text variant="footnote" color="secondary" numberOfLines={1} style={{ marginTop: 2 }}>
                  {compressible ? compressible.name : t('compress.empty')}
                </Text>
              </View>
              <Icon name="chevronLeft" size={18} color={theme.colors.textTertiary} strokeWidth={2} />
            </View>
          </Glass>
        </Pressable>
      </View>

      <View style={{ paddingHorizontal: theme.spacing.xxl, marginTop: theme.spacing.lg }}>
        <Glass cornerRadius={theme.radius.card} intensity="panel" style={{ padding: theme.spacing.xxl }}>
          <View style={{ flexDirection: theme.row, alignItems: 'center' }}>
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 14,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: theme.colors.accentSoft,
                marginEnd: theme.spacing.lg,
              }}
            >
              <Icon name="merge" size={22} color={theme.colors.accent} strokeWidth={1.9} />
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="headline">{t('convert.title')}</Text>
              <Text variant="footnote" color="secondary" numberOfLines={2} style={{ marginTop: 2 }}>
                {t('convert.subtitle')}
              </Text>
            </View>
          </View>

          <View style={{ marginTop: theme.spacing.lg }}>
            {CONVERSIONS.map((conversion, index) => (
              <ConversionRow key={conversion.id} conversion={conversion} first={index === 0} />
            ))}
          </View>
        </Glass>
      </View>

      {renderGroup('tools.organize', ORGANIZE)}
      {renderGroup('tools.optimize', OPTIMIZE)}
      {renderGroup('tools.secure', SECURE)}
      {renderGroup('tools.extract', EXTRACT)}
      {renderGroup('tools.create', CREATE)}

      <GroupLabel>{t('tools.scan.title')}</GroupLabel>
      <View style={{ paddingHorizontal: theme.spacing.xxl }}>
        <Glass cornerRadius={theme.radius.card} intensity="panel" style={{ padding: theme.spacing.xxl }}>
          <View style={{ flexDirection: theme.row, alignItems: 'center' }}>
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 14,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: theme.colors.fill,
                marginEnd: theme.spacing.lg,
              }}
            >
              <Icon name="scan" size={22} color={theme.colors.textPrimary} strokeWidth={1.9} />
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="headline">{t('tools.scan.title')}</Text>
              <Text variant="footnote" color="secondary" style={{ marginTop: 2 }}>
                {t('tools.scan.body')}
              </Text>
            </View>
          </View>
          <View style={{ marginTop: theme.spacing.lg }}>
            <StatusPill ready={scannerReady} readyLabel={t('tools.status.ready')} pendingLabel={t('tools.status.native')} />
          </View>
        </Glass>
      </View>
      {compressOpen && compressible ? (
        <CompressSheet
          fileName={compressible.name}
          currentBytes={compressible.sizeBytes}
          outcome={outcome}
          onCancel={() => {
            setCompressOpen(false);
            setOutcome(null);
          }}
          onRun={(targetBytes) => {
            if (!toolkitAvailable()) {
              setCompressOpen(false);
              setOutcome({ status: 'failed', attempts: [], reason: 'no-engine' });
              return;
            }
            void compressToTarget({
              currentBytes: compressible.sizeBytes,
              targetBytes,
              compress: (quality) => engineCompress(compressible.uri, 0.4 + quality * 0.6, Math.round(40 + quality * 55)),
            }).then((result) => {
              setOutcome(result);
              setCompressOpen(false);
            });
          }}
        />
      ) : null}
    </Screen>
  );
}

function ConversionRow({ conversion, first }: { conversion: Conversion; first: boolean }) {
  const theme = useTheme();
  const { t } = useI18n();
  const support = resolveSupport(conversion, isNativeAvailable);
  const noteKey = limitNoteKey(conversion);
  const ready = support === 'on-device';

  const statusLabel =
    support === 'on-device'
      ? t('convert.status.ready')
      : support === 'pending'
        ? t('convert.status.pending')
        : t('convert.status.unsupported');

  return (
    <View
      style={{
        paddingVertical: theme.spacing.md,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: theme.colors.separator,
      }}
    >
      <View style={{ flexDirection: theme.row, alignItems: 'center' }}>
        <Text
          variant="footnote"
          style={{ flex: 1, fontWeight: '500' }}
          color={support === 'unsupported' ? 'tertiary' : 'primary'}
          numberOfLines={1}
        >
          {t(('convert.' + conversion.id) as StringKey)}
        </Text>
        <View
          style={{
            paddingHorizontal: theme.spacing.sm,
            paddingVertical: 2,
            borderRadius: theme.radius.pill,
            backgroundColor: ready ? 'rgba(52,199,89,0.14)' : theme.colors.fill,
          }}
        >
          <Text variant="caption2" color={ready ? 'success' : 'secondary'} style={{ fontWeight: '600' }}>
            {statusLabel}
          </Text>
        </View>
      </View>
      {noteKey ? (
        <Text variant="caption2" color="tertiary" style={{ marginTop: 3 }}>
          {t(noteKey as StringKey)}
        </Text>
      ) : null}
    </View>
  );
}

function ToolCard({ tool }: { tool: Tool }) {
  const theme = useTheme();
  const { t } = useI18n();
  const ready = isNativeAvailable(tool.needs);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(tool.key)}
      style={({ pressed }) => ({
        width: '48%',
        flexGrow: 1,
        minHeight: 84,
        padding: theme.spacing.lg,
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.surfacePrimary,
        borderWidth: 1,
        borderColor: theme.colors.separator,
        opacity: pressed ? 0.7 : 1,
        justifyContent: 'space-between',
      })}
    >
      <Icon name={tool.icon} size={20} color={ready ? theme.colors.accent : theme.colors.textTertiary} strokeWidth={1.8} />
      <View>
        <Text variant="footnote" style={{ fontWeight: '500' }} numberOfLines={1}>
          {t(tool.key)}
        </Text>
        {!ready ? (
          <Text variant="caption2" color="tertiary" numberOfLines={1} style={{ marginTop: 2 }}>
            {t('tools.status.short')}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

function StatusPill({ ready, readyLabel, pendingLabel }: { ready: boolean; readyLabel: string; pendingLabel: string }) {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: theme.row,
        alignItems: 'center',
        alignSelf: 'flex-start',
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: 5,
        borderRadius: theme.radius.pill,
        backgroundColor: ready ? 'rgba(52,199,89,0.14)' : theme.colors.fill,
      }}
    >
      <View
        style={{
          width: 6,
          height: 6,
          borderRadius: 3,
          backgroundColor: ready ? theme.colors.success : theme.colors.textTertiary,
          marginEnd: theme.spacing.sm,
        }}
      />
      <Text variant="caption2" color={ready ? 'success' : 'secondary'} style={{ fontWeight: '600' }}>
        {ready ? readyLabel : pendingLabel}
      </Text>
    </View>
  );
}

export default ToolsScreen;
