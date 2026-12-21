import React, { useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { useI18n, useTheme } from '../design/ThemeProvider';
import { Screen } from '../components/Screen';
import { Text } from '../components/Text';
import { Icon, type IconName } from '../components/Icon';
import { Glass } from '../components/Glass';
import { GroupLabel } from '../components/SectionHeader';
import { isNativeAvailable, type NativeCapability } from '../services/nativeBridge';
import { useLibrary } from '../state/libraryStore';
import { activeDocuments } from '../services/trash';
import { scanAndImport } from '../services/scanImport';
import { CompressSheet } from '../components/CompressSheet';
import { compressToTarget, type CompressOutcome } from '../services/compressRunner';
import {
  compress as engineCompress,
  deletePages,
  extractPages,
  imagesToPdf,
  merge,
  pageCount,
  pdfToImages,
  pdfToText,
  protect,
  rotatePages,
  saveToDownloads,
  shareFile,
  stamp,
  textToPdf,
  toolkitAvailable,
} from '../services/nativeToolkit';
import { parsePageRanges } from '../services/pdfToolkit';
import { pickDocuments } from '../services/filePicker';
import { Sheet } from '../components/Sheet';
import { Button } from '../components/Button';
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

/**
 * What each tool needs and what it does.
 *
 * Every card in this screen used to be a Pressable with no onPress, so the whole toolkit did
 * nothing when tapped. Each entry below picks its input, runs the native operation that already
 * ships in the APK, and hands the result back to the screen to save.
 */
type ToolInput = 'pdf' | 'files' | 'text' | 'pdfText' | 'pages' | 'order' | 'secret' | 'none';

type ToolOutcome =
  | { kind: 'file'; path: string; fileName: string }
  | { kind: 'text'; text: string }
  | { kind: 'images'; count: number };

type ToolSpec = { input: ToolInput; run: (uris: string[], text: string) => Promise<ToolOutcome> };

const rangeOfAllPages = async (uri: string): Promise<number[]> => {
  const total = await pageCount(uri);
  return Array.from({ length: total }, (_, index) => index);
};

const pagesFrom = (text: string, total: number): number[] => {
  const selection = parsePageRanges(text, total);
  if (selection.error) throw new Error(selection.error.message);
  return selection.pages;
};

const orderFrom = (text: string, total: number): number[] => {
  const pages = text
    .split(',')
    .map((part) => Number(part.trim()))
    .filter((page) => Number.isInteger(page) && page >= 1 && page <= total)
    .map((page) => page - 1);
  if (pages.length === 0) throw new Error('Page order is empty');
  return pages;
};

const CONVERSION_TOOL: Record<string, StringKey> = {
  imagesToPdf: 'tool.imagesToPdf',
  textToPdf: 'tool.textToPdf',
  pdfToText: 'tool.extractText',
  pdfToImages: 'tool.extractImages',
  pdfToPdfCompressed: 'tool.compress',
};

const TOOL_SPECS: Partial<Record<StringKey, ToolSpec>> = {
  'tool.merge': {
    input: 'files',
    run: async (uris) => {
      if (uris.length < 2) throw new Error('Pick at least two files');
      return { kind: 'file', path: await merge(uris), fileName: 'docura-merged.pdf' };
    },
  },
  'tool.split': {
    input: 'pages',
    run: async (uris, text) => {
      const pages = pagesFrom(text, await pageCount(uris[0]!));
      return { kind: 'file', path: await extractPages(uris[0]!, pages), fileName: 'docura-split.pdf' };
    },
  },
  'tool.extractPages': {
    input: 'pages',
    run: async (uris, text) => {
      const pages = pagesFrom(text, await pageCount(uris[0]!));
      return { kind: 'file', path: await extractPages(uris[0]!, pages), fileName: 'docura-pages.pdf' };
    },
  },
  'tool.reorder': {
    input: 'order',
    run: async (uris, text) => {
      const pages = orderFrom(text, await pageCount(uris[0]!));
      return { kind: 'file', path: await extractPages(uris[0]!, pages), fileName: 'docura-reordered.pdf' };
    },
  },
  'tool.deletePages': {
    input: 'pages',
    run: async (uris, text) => {
      const pages = pagesFrom(text, await pageCount(uris[0]!));
      return { kind: 'file', path: await deletePages(uris[0]!, pages), fileName: 'docura-trimmed.pdf' };
    },
  },
  'tool.rotate': {
    input: 'pdf',
    run: async (uris) => ({
      kind: 'file',
      path: await rotatePages(uris[0]!, await rangeOfAllPages(uris[0]!), 90),
      fileName: 'docura-rotated.pdf',
    }),
  },
  'tool.compress': {
    input: 'pdf',
    run: async (uris) => {
      const result = await engineCompress(uris[0]!, 0.6, 55);
      return { kind: 'file', path: result.path, fileName: 'docura-compressed.pdf' };
    },
  },
  'tool.password': {
    input: 'secret',
    run: async (uris, text) => {
      if (!text) throw new Error('Password is empty');
      return { kind: 'file', path: await protect(uris[0]!, text, text), fileName: 'docura-protected.pdf' };
    },
  },
  'tool.watermark': {
    input: 'pdfText',
    run: async (uris, text) => ({
      kind: 'file',
      path: await stamp(uris[0]!, text, false),
      fileName: 'docura-watermarked.pdf',
    }),
  },
  'tool.pageNumbers': {
    input: 'pdf',
    run: async (uris) => ({
      kind: 'file',
      path: await stamp(uris[0]!, '', true),
      fileName: 'docura-numbered.pdf',
    }),
  },
  'tool.extractText': {
    input: 'pdf',
    run: async (uris) => {
      const result = await pdfToText(uris[0]!);
      return { kind: 'text', text: result.text };
    },
  },
  'tool.extractImages': {
    input: 'pdf',
    run: async (uris) => {
      const images = await pdfToImages(uris[0]!, 2);
      for (const [index, path] of images.entries()) {
        await saveToDownloads(path, `docura-page-${index + 1}.png`, 'image/png');
      }
      return { kind: 'images', count: images.length };
    },
  },
  'tool.textToPdf': {
    input: 'text',
    run: async (_uris, text) => {
      if (!text.trim()) throw new Error('Text is empty');
      return { kind: 'file', path: await textToPdf(text), fileName: 'docura-text.pdf' };
    },
  },
  'tool.imagesToPdf': {
    input: 'files',
    run: async (uris) => {
      if (uris.length === 0) throw new Error('Pick at least one image');
      return { kind: 'file', path: await imagesToPdf(uris), fileName: 'docura-images.pdf' };
    },
  },
};

export type ToolsScreenProps = {
  /** Opens the compress sheet on mount; preview harness only. */
  previewCompress?: 'open' | 'met' | 'short' | false;
  /** Opens the text-to-PDF prompt sheet on mount; preview harness only. */
  previewPrompt?: boolean;
};

export function ToolsScreen({ previewCompress = false, previewPrompt = false }: ToolsScreenProps) {
  const theme = useTheme();
  const { t } = useI18n();
  const documents = activeDocuments(useLibrary((s) => s.documents));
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
  const [pending, setPending] = useState<{ key: StringKey; spec: ToolSpec } | null>(
    previewPrompt && TOOL_SPECS['tool.textToPdf'] ? { key: 'tool.textToPdf', spec: TOOL_SPECS['tool.textToPdf']! } : null,
  );
  const [promptValue, setPromptValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [toolResult, setToolResult] = useState<{ kind: 'file' | 'text' | 'images'; title: string; body: string; sharePath?: string } | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const promptKeyFor = (input: ToolInput): StringKey =>
    input === 'secret'
      ? 'tools.prompt.password'
      : input === 'pages'
        ? 'tools.prompt.pages'
        : input === 'order'
          ? 'tools.prompt.order'
          : input === 'pdfText'
            ? 'tools.prompt.watermark'
            : 'tools.prompt.text';

  const execute = async (spec: ToolSpec, text: string) => {
    setBusy(true);
    try {
      let uris: string[] = [];
      if (spec.input !== 'text' && spec.input !== 'none') {
        const picked = await pickDocuments();
        uris = picked.map((file) => file.uri);
        if (uris.length === 0) return;
      }
      const result = await spec.run(uris, text);
      if (result.kind === 'file') {
        const saved = await saveToDownloads(result.path, result.fileName);
        setToolResult({
          kind: 'file',
          title: t('tools.result.title'),
          body: `${saved.fileName} · ${t('tools.result.savedTo')}${saved.location}`,
          sharePath: result.path,
        });
      } else if (result.kind === 'text') {
        setToolResult({ kind: 'text', title: t('tools.result.textTitle'), body: result.text || '—' });
      } else {
        setToolResult({ kind: 'images', title: t('tools.result.title'), body: `${result.count}` });
      }
    } catch (error: any) {
      setFailure(error?.message ?? String(error));
    } finally {
      setBusy(false);
    }
  };

  const handleConversion = (conversion: Conversion) => {
    if (conversion.id === 'pdfToPdfCompressed') {
      if (compressible) setCompressOpen(true);
      else setFailure(t('compress.empty'));
      return;
    }
    const key = CONVERSION_TOOL[conversion.id];
    if (key) void handleTool(key);
  };

  const handleTool = async (key: StringKey) => {
    const spec = TOOL_SPECS[key];
    if (!spec || !toolkitAvailable()) {
      setFailure(t('tools.unsupported'));
      return;
    }
    if (spec.input === 'text' || spec.input === 'pdfText' || spec.input === 'pages' || spec.input === 'order' || spec.input === 'secret') {
      setPromptValue('');
      setPending({ key, spec });
      return;
    }
    await execute(spec, '');
  };

  // The biggest file in the library is the one worth compressing.
  const heaviest = [...documents].sort((a, b) => b.sizeBytes - a.sizeBytes)[0] ?? null;
  const compressible = heaviest && heaviest.kind === 'pdf' ? heaviest : null;
  const scannerReady = isNativeAvailable('scanner');

  const renderGroup = (label: StringKey, tools: Tool[]) => (
    <View>
      <GroupLabel>{t(label)}</GroupLabel>
      <View style={{ paddingHorizontal: theme.spacing.xxl, flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.md }}>
        {tools.map((tool) => (
          <ToolCard
            key={tool.key}
            tool={tool}
            onPress={() => void handleTool(tool.key)}
            unavailable={!TOOL_SPECS[tool.key]}
          />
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
              <ConversionRow
                key={conversion.id}
                conversion={conversion}
                first={index === 0}
                onRun={handleConversion}
              />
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
        <Pressable
          onPress={() => void scanAndImport()}
          accessibilityRole="button"
          accessibilityLabel={t('tools.scan.title')}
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
        </Pressable>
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

      {pending ? (
        <Sheet
          title={t(promptKeyFor(pending.spec.input))}
          onCancel={() => setPending(null)}
          actions={
            <Button
              label={t('tools.run')}
              onPress={() => {
                const job = pending;
                setPending(null);
                if (job) void execute(job.spec, promptValue);
              }}
            />
          }
        >
          <TextInput
            value={promptValue}
            onChangeText={setPromptValue}
            autoFocus
            accessibilityLabel={t(promptKeyFor(pending.spec.input))}
            style={[
              theme.type.callout,
              {
                minHeight: theme.control.md,
                paddingHorizontal: theme.spacing.lg,
                borderRadius: theme.radius.card,
                borderWidth: 1,
                borderColor: theme.colors.separator,
                backgroundColor: theme.colors.background,
                color: theme.colors.textPrimary,
                textAlign: theme.textAlign,
              },
            ]}
          />
        </Sheet>
      ) : null}

      {toolResult ? (
        <Sheet
          title={toolResult.title}
          onCancel={() => setToolResult(null)}
          actions={
            toolResult.sharePath ? (
              <Button label={t('tools.result.share')} onPress={() => void shareFile(toolResult.sharePath!, 'application/pdf')} />
            ) : undefined
          }
        >
          <ScrollView style={{ maxHeight: 260 }} showsVerticalScrollIndicator={false}>
            <Text variant="callout" color="secondary">
              {toolResult.body}
            </Text>
          </ScrollView>
        </Sheet>
      ) : null}

      {failure ? (
        <Sheet title={t('tools.error.title')} onCancel={() => setFailure(null)}>
          <Text variant="callout" color="secondary">
            {failure}
          </Text>
        </Sheet>
      ) : null}

      {busy ? (
        <View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 0,
            bottom: 0,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'rgba(0,0,0,0.32)',
          }}
        >
          <Text variant="headline">{t('tools.run.running')}</Text>
        </View>
      ) : null}
    </Screen>
  );
}

function ConversionRow({
  conversion,
  first,
  onRun,
}: {
  conversion: Conversion;
  first: boolean;
  onRun?: (conversion: Conversion) => void;
}) {
  const theme = useTheme();
  const { t } = useI18n();
  const support = resolveSupport(conversion, isNativeAvailable);
  const noteKey = limitNoteKey(conversion);
  const ready = support === 'on-device';

  // A row that cannot run says so in words and is dimmed; a row that can run is a button.
  const statusLabel = ready ? t('convert.status.ready') : t('convert.notAvailable');

  return (
    <Pressable
      onPress={ready && onRun ? () => onRun(conversion) : undefined}
      accessibilityRole={ready ? 'button' : 'text'}
      accessibilityLabel={t(('convert.' + conversion.id) as StringKey)}
      style={{
        paddingVertical: theme.spacing.md,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: theme.colors.separator,
        opacity: ready ? 1 : 0.45,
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
    </Pressable>
  );
}

function ToolCard({ tool, onPress, unavailable }: { tool: Tool; onPress?: () => void; unavailable?: boolean }) {
  const theme = useTheme();
  const { t } = useI18n();
  const ready = isNativeAvailable(tool.needs) && !unavailable;

  return (
    <Pressable
      onPress={onPress}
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
