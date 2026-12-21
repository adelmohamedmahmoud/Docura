import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, PanResponder, Pressable, ScrollView, TextInput, View, useWindowDimensions } from 'react-native';
import { useI18n, useTheme } from '../design/ThemeProvider';
import { useInsets } from '../design/insets';
import { Text } from '../components/Text';
import { Icon } from '../components/Icon';
import { Glass } from '../components/Glass';
import { Sheet } from '../components/Sheet';
import { useReader } from '../state/readerStore';
import type { PdfPageSource } from '../services/pdfEngine';
import Svg, { Polyline } from 'react-native-svg';
import { useAnnotations } from '../state/annotationStore';
import { MARK_SIZES } from '../services/annotations';
import { ColorPicker } from '../components/ColorPicker';
import { documentIdentity, rectFromDrag, isMeaningfulRect, type Annotation } from '../services/annotations';
import { downloadDestination, downloadOriginal, downloadFlattened } from '../services/flattenService';
import { useSettings } from '../state/settingsStore';
import { pickDownloadFolder, forgetDownloadFolder } from '../services/nativeToolkit';
import { formatBytes } from '../services/format';
import { flattenReadiness, shareFlattened, type FlattenWarning } from '../services/flattenService';
import { toolkitAvailable } from '../services/nativeToolkit';

const EMPTY_ANNOTATIONS: Annotation[] = [];

export type PdfReaderScreenProps = {
  source: PdfPageSource;
  /** Last page the user was on, restored on open. 0-based. */
  initialPage?: number;
  onClose: () => void;
  onPageChange?: (page: number) => void;
  /** Keeps the chrome on screen; used by the preview harness for review shots. */
  chromeSticky?: boolean;
  /** Opens the note composer on mount; preview harness only. */
  previewNote?: boolean;
  /** Preview only: opens the download sheet, or shows a saved confirmation, in a still. */
  previewDownload?: 'sheet' | 'done' | false;
  /** Opens the share states on mount; preview harness only. */
  previewShare?: 'warning' | 'notice' | false;
};

export function PdfReaderScreen({
  source,
  initialPage = 0,
  onClose,
  onPageChange,
  chromeSticky = false,
  previewNote = false,
  previewShare = false,
  previewDownload = false,
}: PdfReaderScreenProps) {
  const theme = useTheme();
  const { t, n, language } = useI18n();
  const insets = useInsets();

  const scrollRef = useRef<React.ElementRef<typeof ScrollView>>(null);
  const [current, setCurrent] = useState(Math.min(initialPage, source.pageCount - 1));
  const [chrome, setChrome] = useState(true);
  const [shareWarnings, setShareWarnings] = useState<FlattenWarning[] | null>(
    previewShare === 'warning' ? ['arabic-note'] : null,
  );
  const [shareNotice, setShareNotice] = useState<string | null>(null);
  // Saving to the phone's Downloads folder: the sheet, then the outcome, stated in Arabic
  // with the file name and size the platform reports.
  const [downloadOpen, setDownloadOpen] = useState(previewDownload === 'sheet');
  const [downloadResult, setDownloadResult] = useState<
    { ok: boolean; name: string; size: number; folder: string; fellBack: boolean } | null
  >(
    previewDownload === 'done'
      ? {
          ok: true,
          name: 'محاضرات تحليل النظم.pdf',
          size: 4404019,
          folder: useSettings.getState().downloadFolder?.name ?? t('download.downloadsFolder'),
          fellBack: false,
        }
      : null,
  );
  // The folder the user chose, remembered across restarts by the persisted uri permission.
  const downloadFolder = useSettings((s) => s.downloadFolder);
  const setDownloadFolder = useSettings((s) => s.setDownloadFolder);
  const destinationName = downloadFolder ? downloadFolder.name : t('download.downloadsFolder');
  const [noteDraft, setNoteDraft] = useState<{ page: number; at: { x: number; y: number }; text: string } | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // The rail and header hide themselves: a reader must never cover the page.
  const scheduleHide = () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setChrome(false), 2200);
  };

  useEffect(() => {
    if (previewShare === 'notice') setShareNotice(t('share.noEngine'));
  }, [previewShare]);

  useEffect(() => {
    if (previewNote) setNoteDraft({ page: 0, at: { x: 0.2, y: 0.3 }, text: '' });
  }, [previewNote]);

  useEffect(() => {
    if (chromeSticky) return undefined;
    scheduleHide();
    return () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, []);
  const setReaderPage = useReader((s) => s.setCurrentPage);

  /**
   * Sharing a marked-up document means flattening the marks into a copy first. If the
   * engine is not in this build, or the marks would flatten badly, the user hears it
   * before anything is produced.
   */
  const saveToDownloads = async (marked: boolean) => {
    setDownloadOpen(false);
    try {
      // One resolver for both choices: a revoked or deleted folder falls back to Downloads.
      const { target, fellBack } = await downloadDestination(downloadFolder);
      const saved = marked
        ? await downloadFlattened(source.id, annotations, source.title, target)
        : await downloadOriginal(source.id, source.title, target);
      const folder =
        saved.location && saved.location.length > 0 && saved.location !== 'Downloads'
          ? saved.location
          : t('download.downloadsFolder');
      setDownloadResult({ ok: true, name: saved.fileName, size: saved.sizeBytes, folder, fellBack });
    } catch {
      setDownloadResult({ ok: false, name: '', size: 0, folder: '', fellBack: false });
    }
  };

  /** Opens the system folder picker and remembers the choice; the sheet stays open. */
  const chooseDownloadFolder = async () => {
    try {
      const picked = await pickDownloadFolder();
      setDownloadFolder(picked);
    } catch {
      // Cancelling the picker is not an error: the destination stays as it was.
    }
  };

  const resetDownloadFolder = async () => {
    if (downloadFolder) await forgetDownloadFolder(downloadFolder.uri).catch(() => false);
    setDownloadFolder(null);
  };

  const startShare = () => {
    const readiness = flattenReadiness(annotations, toolkitAvailable());
    if (!readiness.ok) {
      setShareNotice(readiness.reason === 'no-engine' ? t('share.noEngine') : t('share.nothing'));
      return;
    }
    if (readiness.warnings.length > 0) {
      setShareWarnings(readiness.warnings);
      return;
    }
    void runShare();
  };

  const runShare = async () => {
    setShareWarnings(null);
    try {
      await shareFlattened(source.id, annotations, source.title);
    } catch (error: any) {
      setShareNotice(error?.message === 'no-engine' ? t('share.noEngine') : t('share.failed'));
    }
  };

  const docKey = source.identity ?? documentIdentity({ sizeBytes: 0, name: source.title });
  // A fresh [] inside the selector makes zustand hand back a new reference on every read,
  // which re-renders the screen forever and ends in "Maximum update depth exceeded".
  // The empty case must return one shared constant.
  const annotations = useAnnotations((s) => s.byDocument[docKey]?.present) ?? EMPTY_ANNOTATIONS;
  const addAnnotation = useAnnotations((s) => s.add);
  const undoAnnotation = useAnnotations((s) => s.undo);
  const redoAnnotation = useAnnotations((s) => s.redo);
  const activeColor = useAnnotations((s) => s.activeColor);
  const activeKind = useAnnotations((s) => s.activeKind);
  const setActiveColor = useAnnotations((s) => s.setActiveColor);
  const tool = useAnnotations((s) => s.tool);
  const setTool = useAnnotations((s) => s.setTool);
  const markSize = useAnnotations((s) => s.markSize);
  const setMarkSize = useAnnotations((s) => s.setMarkSize);
  const erasePath = useAnnotations((s) => s.erase);
  const recentColours = useAnnotations((s) => s.recentColours);
  const rememberColour = useAnnotations((s) => s.addRecentColour);
  const [pickerOpen, setPickerOpen] = useState(false);
  const hydrateAnnotations = useAnnotations((s) => s.hydrate);

  useEffect(() => {
    hydrateAnnotations(docKey);
  }, [docKey, hydrateAnnotations]);

  const [drag, setDrag] = useState<{
    page: number;
    start: { x: number; y: number };
    current: { x: number; y: number };
    path: Array<{ x: number; y: number }>;
  } | null>(null);

  // Pages are sized as a percentage of the viewport, so fit-to-width holds on any
  // screen and needs no measurement. Each page keeps its own aspect ratio, which is
  // what makes mixed portrait/landscape documents fit without clipping.
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const pageAspect = (index: number) => {
    const page = source.page(index);
    return page ? page.widthPt / page.heightPt : 595 / 842;
  };
  // Explicit pixel box: a percentage width plus an aspect ratio lets a bitmap wider
  // than its box bleed past the edge in some renderers, which cropped real content.
  const pageWidth = Math.floor(windowWidth);

  useEffect(() => {
    if (initialPage <= 0) return undefined;
    const timer = setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: false });
    }, 80);
    return () => clearTimeout(timer);
  }, [initialPage]);

  /**
   * Asks the engine for the pages the reader is about to show.
   *
   * The native renderer is lazy: page() returns null until prepare() has produced the bitmap.
   * Without this the reader mounted with the right document and drew empty boxes, which looks
   * exactly like a document that failed to open.
   */
  const [prepared, setPrepared] = useState(0);
  // A page that failed once is not retried on every render: that would spin.
  const attemptedPages = useRef(new Set<number>());
  useEffect(() => {
    const prepare = source.prepare?.bind(source);
    if (!prepare) return undefined;
    let live = true;
    const wanted = [current, current + 1, current - 1].filter(
      (index) => index >= 0 && index < source.pageCount && !attemptedPages.current.has(index),
    );
    void (async () => {
      for (const index of wanted) {
        if (source.page(index)) continue;
        attemptedPages.current.add(index);
        try {
          await prepare(index, pageWidth);
        } catch (error) {
          console.error('[docura] rendering page failed', index, error);
        }
        if (!live) return;
        setPrepared((value) => value + 1);
      }
    })();
    return () => {
      live = false;
    };
  }, [current, source, pageWidth, prepared]);

  const handleScroll = (offsetY: number, viewportHeight: number, contentHeight: number) => {
    const usable = Math.max(1, contentHeight - viewportHeight);
    const ratio = Math.min(1, Math.max(0, offsetY / usable));
    const index = Math.round(ratio * (source.pageCount - 1));
    if (index !== current) {
      setCurrent(index);
      setReaderPage(index);
      onPageChange?.(index);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.scheme === 'dark' ? '#0B0B0C' : '#E8E8EC' }}>
      <Pressable onPress={() => { setChrome((value) => !value); scheduleHide(); }} style={{ flex: 1 }}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{ paddingTop: insets.top + 64, paddingBottom: insets.bottom + 96, alignItems: 'center' }}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScrollBeginDrag={() => setChrome(false)}
        onScrollEndDrag={scheduleHide}
        onMomentumScrollEnd={scheduleHide}
        onScroll={(event) =>
          handleScroll(
            event.nativeEvent.contentOffset.y,
            event.nativeEvent.layoutMeasurement.height,
            event.nativeEvent.contentSize.height,
          )
        }
      >
        {Array.from({ length: source.pageCount }).map((_, index) => {
          const page = source.page(index);
          const boxWidth = pageWidth;
          const boxHeight = Math.round(pageWidth / pageAspect(index));
          const pageAnnotations = annotations.filter((annotation) => annotation.page === index);
          const responder = PanResponder.create({
            onStartShouldSetPanResponder: () => true,
            onMoveShouldSetPanResponder: () => true,
            onPanResponderGrant: (event) => {
              const point = {
                x: event.nativeEvent.locationX / boxWidth,
                y: event.nativeEvent.locationY / boxHeight,
              };
              setDrag({ page: index, start: point, current: point, path: [point] });
            },
            onPanResponderMove: (event) => {
              setDrag((value) =>
                value && value.page === index
                  ? {
                      ...value,
                      current: { x: event.nativeEvent.locationX / boxWidth, y: event.nativeEvent.locationY / boxHeight },
                      path: [
                        ...value.path,
                        { x: event.nativeEvent.locationX / boxWidth, y: event.nativeEvent.locationY / boxHeight },
                      ],
                    }
                  : value,
              );
            },
            onPanResponderRelease: () => {
              setDrag((value) => {
                if (!value || value.page !== index) return null;

                if (tool === 'note') {
                  setNoteDraft({ page: index, at: value.start, text: '' });
                  return null;
                }

                if (tool === 'signature') {
                  if (value.path.length > 1) {
                    addAnnotation(docKey, {
                      id: `an-${Date.now()}`,
                      kind: 'signature',
                      page: index,
                      color: activeColor,
                      rects: [],
                      strokes: [value.path],
                      size: markSize,
                      createdAt: new Date().toISOString(),
                    });
                  }
                  return null;
                }

                if (tool === 'eraser') {
                  // One commit for the whole drag, so undo brings the mark back whole.
                  erasePath(docKey, value.path);
                  return null;
                }

                if (activeKind === 'ink') {
                  if (value.path.length > 1) {
                    addAnnotation(docKey, {
                      id: `an-${Date.now()}`,
                      kind: 'ink',
                      page: index,
                      color: activeColor,
                      rects: [],
                      strokes: [value.path],
                      size: markSize,
                      createdAt: new Date().toISOString(),
                    });
                  }
                  return null;
                }

                const rect = rectFromDrag(value.start, value.current);
                if (isMeaningfulRect(rect)) {
                  addAnnotation(docKey, {
                    id: `an-${Date.now()}`,
                    kind: activeKind,
                    page: index,
                    color: activeColor,
                    rects: [rect],
                    size: markSize,
                    createdAt: new Date().toISOString(),
                  });
                }
                return null;
              });
            },
          });
          return (
            <View
              key={index}
              style={{
                width: pageWidth,
                height: Math.round(pageWidth / pageAspect(index)),
                overflow: 'hidden',
                marginBottom: 8,
                backgroundColor: '#FFFFFF',
                ...(theme.scheme === 'light'
                  ? { shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } }
                  : {}),
              }}
            >
              {page ? (
                <Image
                  source={{ uri: page.uri }}
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                  resizeMode="contain"
                />
              ) : null}

              {/* Annotation overlay, positioned from page-relative coordinates */}
              <View style={{ position: 'absolute', left: 0, top: 0, width: boxWidth, height: boxHeight }} {...responder.panHandlers}>
                {pageAnnotations.map((annotation) =>
                  annotation.rects.map((rect, rectIndex) => (
                    <View
                      key={`${annotation.id}-${rectIndex}`}
                      pointerEvents="none"
                      style={{
                        position: 'absolute',
                        left: rect.x * boxWidth,
                        top: rect.y * boxHeight,
                        width: Math.max(2, rect.w * boxWidth),
                        height:
                          annotation.kind === 'underline' || annotation.kind === 'strike'
                            ? 2
                            : Math.max(2, rect.h * boxHeight),
                        backgroundColor: annotation.color,
                        opacity: annotation.kind === 'highlight' ? 0.38 : 0.9,
                        borderRadius: 2,
                      }}
                    />
                  )),
                )}
                {pageAnnotations
                  .filter((annotation) => annotation.kind === 'ink' && annotation.strokes)
                  .map((annotation) => (
                    <Svg key={`ink-${annotation.id}`} width={boxWidth} height={boxHeight} style={{ position: 'absolute', left: 0, top: 0 }}>
                      {(annotation.strokes ?? []).map((stroke, strokeIndex) => (
                        <Polyline
                          key={strokeIndex}
                          points={stroke.map((point) => `${point.x * boxWidth},${point.y * boxHeight}`).join(' ')}
                          fill="none"
                          stroke={annotation.color}
                          strokeWidth={Math.max(1.5, (annotation.size ?? 0.006) * boxWidth)}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      ))}
                    </Svg>
                  ))}

                {drag && drag.page === index && tool === 'eraser' ? (
                  <View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      left: drag.current.x * boxWidth - 14,
                      top: drag.current.y * boxHeight - 14,
                      width: 28,
                      height: 28,
                      borderRadius: 14,
                      borderWidth: 1.5,
                      borderColor: theme.colors.textPrimary,
                      backgroundColor: 'rgba(255,255,255,0.35)',
                    }}
                  />
                ) : null}

                {drag && drag.page === index && tool === 'pen' && activeKind !== 'ink' ? (
                  <View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      left: Math.min(drag.start.x, drag.current.x) * boxWidth,
                      top: Math.min(drag.start.y, drag.current.y) * boxHeight,
                      width: Math.abs(drag.current.x - drag.start.x) * boxWidth,
                      height: Math.abs(drag.current.y - drag.start.y) * boxHeight,
                      backgroundColor: activeColor,
                      opacity: 0.3,
                      borderWidth: 1,
                      borderColor: activeColor,
                    }}
                  />
                ) : null}
              </View>
            </View>
          );
        })}
      </ScrollView>
      </Pressable>


      {pickerOpen ? (
        <ColorPicker
          value={activeColor}
          recent={recentColours}
          onChange={(hex) => {
            setActiveColor(hex);
          }}
          onClose={() => {
            rememberColour(activeColor);
            setPickerOpen(false);
          }}
        />
      ) : null}

      {chrome ? (
        <>
          <Glass
            cornerRadius={theme.radius.xl}
            intensity="panel"
            style={{
              position: 'absolute',
              top: insets.top + 6,
              left: theme.spacing.lg,
              right: theme.spacing.lg,
              paddingHorizontal: theme.spacing.md,
              paddingVertical: theme.spacing.sm,
            }}
          >
            <View style={{ flexDirection: theme.row, alignItems: 'center' }}>
              <Pressable onPress={onClose} accessibilityLabel={t('common.close')} style={{ padding: theme.spacing.sm }}>
                <Icon name={theme.isRTL ? 'chevronRight' : 'chevronLeft'} size={21} color={theme.colors.accent} strokeWidth={2.2} />
              </Pressable>
              <View style={{ flex: 1, marginHorizontal: theme.spacing.sm, minWidth: 0 }}>
                <Text variant="footnote" numberOfLines={1} style={{ fontWeight: '600' }}>
                  {source.title}
                </Text>
                <Text variant="caption2" color="secondary">
                  {`${n(current + 1)} ${t('common.of')} ${n(source.pageCount)}`}
                </Text>
              </View>
              <Pressable onPress={() => setDownloadOpen(true)} accessibilityLabel={t('download.title')} style={{ padding: theme.spacing.sm }}>
                <Icon name="download" size={19} color={theme.colors.textPrimary} strokeWidth={2} />
              </Pressable>
              <Pressable onPress={startShare} accessibilityLabel={t('common.share')} style={{ padding: theme.spacing.sm }}>
                <Icon name="share" size={19} color={theme.colors.textPrimary} strokeWidth={2} />
              </Pressable>
            </View>
          </Glass>

          <Glass
            cornerRadius={theme.radius.pill}
            intensity="panel"
            style={{
              position: 'absolute',
              bottom: insets.bottom + 70,
              alignSelf: 'center',
              flexDirection: theme.row,
              alignItems: 'center',
              paddingHorizontal: theme.spacing.md,
              paddingVertical: theme.spacing.sm,
              gap: theme.spacing.md,
            }}
          >
            <Pressable
              onPress={() => setPickerOpen(true)}
              accessibilityLabel={t('picker.title')}
              style={{
                width: 24,
                height: 24,
                borderRadius: 12,
                backgroundColor: activeColor,
                borderWidth: 2,
                borderColor: theme.colors.textPrimary,
              }}
            />
            {recentColours.slice(0, 3).map((colour) => (
              <Pressable
                key={colour}
                onPress={() => setActiveColor(colour)}
                accessibilityLabel={colour}
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: 9,
                  backgroundColor: colour,
                  borderWidth: activeColor === colour ? 2 : 0,
                  borderColor: theme.colors.textPrimary,
                }}
              />
            ))}
            {(
              [
                { key: 'pen', icon: 'pen' },
                { key: 'note', icon: 'text' },
                { key: 'signature', icon: 'signature' },
                { key: 'eraser', icon: 'eraser' },
              ] as const
            ).map((entry) => {
              const selected = tool === entry.key;
              return (
                <Pressable
                  key={entry.key}
                  onPress={() => setTool(entry.key)}
                  accessibilityLabel={t(('toolbar.' + entry.key) as any)}
                  accessibilityState={{ selected }}
                  style={{
                    paddingHorizontal: 5,
                    paddingVertical: 2,
                    borderRadius: 8,
                    backgroundColor: selected ? theme.colors.accentSoft : 'transparent',
                  }}
                >
                  <Icon
                    name={entry.icon}
                    size={17}
                    color={selected ? theme.colors.accent : theme.colors.textSecondary}
                    strokeWidth={2}
                  />
                </Pressable>
              );
            })}
            <View style={{ flexDirection: theme.row, alignItems: 'center', gap: 6 }}>
              {MARK_SIZES.map((size) => (
                <Pressable
                  key={size}
                  onPress={() => setMarkSize(size)}
                  accessibilityLabel={`size ${size}`}
                  style={{ width: 22, height: 22, alignItems: 'center', justifyContent: 'center' }}
                >
                  <View
                    style={{
                      width: 4 + size * 900,
                      height: 4 + size * 900,
                      borderRadius: 12,
                      backgroundColor: markSize === size ? theme.colors.accent : theme.colors.textTertiary,
                    }}
                  />
                </Pressable>
              ))}
            </View>
            <Pressable onPress={() => undoAnnotation(docKey)} accessibilityLabel={t('common.cancel')} style={{ paddingHorizontal: 6 }}>
              <Icon name="rotate" size={18} color={theme.colors.textPrimary} strokeWidth={2} />
            </Pressable>
            <Pressable onPress={() => redoAnnotation(docKey)} accessibilityLabel={t('common.done')} style={{ paddingHorizontal: 6 }}>
              <Icon name="arrowRight" size={18} color={theme.colors.textPrimary} strokeWidth={2} />
            </Pressable>
          </Glass>

          <Glass
            cornerRadius={theme.radius.lg}
            intensity="panel"
            style={{
              position: 'absolute',
              bottom: insets.bottom + 12,
              left: theme.spacing.lg,
              right: theme.spacing.lg,
              padding: theme.spacing.sm,
            }}
          >
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: theme.spacing.sm }}>
              {Array.from({ length: source.pageCount }).map((_, index) => {
                const page = source.page(index);
                return (
                  <Pressable
                    key={index}
                    onPress={() => {
                      scrollRef.current?.scrollTo({ y: 0, animated: true });
                      setCurrent(index);
                      setReaderPage(index);
                    }}
                    style={{
                      width: 34,
                      height: 46,
                      borderRadius: 5,
                      overflow: 'hidden',
                      borderWidth: 1.5,
                      borderColor: index === current ? theme.colors.accent : 'transparent',
                    }}
                  >
                    {page ? <Image source={{ uri: page.uri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </Glass>
        </>
      ) : null}
      {downloadResult ? (
        <Pressable
          onPress={() => setDownloadResult(null)}
          accessibilityLabel={downloadResult.ok ? t('download.done') : t('download.failed')}
          style={{
            position: 'absolute',
            left: theme.spacing.lg,
            right: theme.spacing.lg,
            bottom: insets.bottom + 130,
            padding: theme.spacing.lg,
            borderRadius: theme.radius.md,
            backgroundColor: theme.colors.surfacePrimary,
            borderWidth: 1,
            borderColor: theme.colors.separator,
          }}
        >
          <Text variant="footnote" style={{ fontWeight: '600' }}>
            {downloadResult.ok ? t('download.done') : t('download.failed')}
          </Text>
          <Text variant="caption2" color="secondary" style={{ marginTop: theme.spacing.xxs }}>
            {downloadResult.ok
              ? `${downloadResult.name} · ${formatBytes(downloadResult.size, language)}`
              : t('download.failedBody')}
          </Text>
          {downloadResult.ok ? (
            <Text variant="caption2" color="secondary" style={{ marginTop: theme.spacing.xxs }}>
              {downloadResult.folder}
            </Text>
          ) : null}
          {downloadResult.fellBack ? (
            <Text variant="caption2" color="secondary" style={{ marginTop: theme.spacing.xxs }}>
              {t('download.folderLost')}
            </Text>
          ) : null}
        </Pressable>
      ) : null}

      {downloadOpen ? (
        <Sheet title={t('download.title')} onCancel={() => setDownloadOpen(false)}>
            <View
              style={{
                marginTop: theme.spacing.md,
                padding: theme.spacing.lg,
                borderRadius: theme.radius.sm,
                borderWidth: 1,
                borderColor: theme.colors.separator,
              }}
            >
              <Text variant="caption2" color="secondary">
                {t('download.destination')}
              </Text>
              <Text variant="callout" style={{ fontWeight: '600', marginTop: theme.spacing.xxs }}>
                {destinationName}
              </Text>
              <View style={{ flexDirection: 'row', marginTop: theme.spacing.sm, columnGap: theme.spacing.md }}>
                <Pressable
                  onPress={() => void chooseDownloadFolder()}
                  accessibilityLabel={t('download.changeFolder')}
                  style={{ minHeight: theme.control.sm, justifyContent: 'center', paddingVertical: theme.spacing.xxs }}
                >
                  <Text variant="footnote" color="accent">
                    {t('download.changeFolder')}
                  </Text>
                </Pressable>
                {downloadFolder ? (
                  <Pressable
                    onPress={() => void resetDownloadFolder()}
                    accessibilityLabel={t('download.useDefault')}
                    style={{ minHeight: theme.control.sm, justifyContent: 'center', paddingVertical: theme.spacing.xxs }}
                  >
                    <Text variant="footnote" color="secondary">
                      {t('download.useDefault')}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
            {[
              { marked: false, title: t('download.original'), body: t('download.originalBody') },
              ...(annotations.length > 0
                ? [{ marked: true, title: t('download.marked'), body: t('download.markedBody') }]
                : []),
            ].map((choice) => (
              <Pressable
                key={choice.title}
                onPress={() => void saveToDownloads(choice.marked)}
                accessibilityLabel={choice.title}
                style={{
                  marginTop: theme.spacing.md,
                  padding: theme.spacing.lg,
                  borderRadius: theme.radius.sm,
                  backgroundColor: theme.colors.fill,
                }}
              >
                <Text variant="callout" style={{ fontWeight: '600' }}>
                  {choice.title}
                </Text>
                <Text variant="caption2" color="secondary" style={{ marginTop: theme.spacing.xxs }}>
                  {choice.body}
                </Text>
              </Pressable>
            ))}
        </Sheet>
      ) : null}

      {shareNotice ? (
        <Pressable
          onPress={() => setShareNotice(null)}
          accessibilityLabel={shareNotice}
          style={{
            position: 'absolute',
            left: theme.spacing.lg,
            right: theme.spacing.lg,
            bottom: insets.bottom + 140,
            padding: theme.spacing.lg,
            borderRadius: theme.radius.md,
            backgroundColor: theme.colors.surfacePrimary,
            borderWidth: 1,
            borderColor: theme.colors.separator,
          }}
        >
          <Text variant="footnote" color="secondary">
            {shareNotice}
          </Text>
        </Pressable>
      ) : null}

      {shareWarnings ? (
        <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.32)', justifyContent: 'flex-end' }}>
          <View
            style={{
              margin: theme.spacing.lg,
              padding: theme.spacing.xxl,
              borderRadius: theme.radius.sheet,
              backgroundColor: theme.colors.surfacePrimary,
              borderWidth: 1,
              borderColor: theme.colors.separator,
            }}
          >
            <Text variant="headline">{t('share.title')}</Text>
            {shareWarnings.map((warning) => (
              <Text key={warning} variant="footnote" color="secondary" style={{ marginTop: theme.spacing.sm }}>
                {t(('share.warn.' + warning) as any)}
              </Text>
            ))}
            <View style={{ flexDirection: theme.row, justifyContent: 'flex-end', marginTop: theme.spacing.lg, gap: theme.spacing.md }}>
              <Pressable onPress={() => setShareWarnings(null)} accessibilityLabel={t('common.cancel')} style={{ paddingVertical: theme.spacing.sm, paddingHorizontal: theme.spacing.lg }}>
                <Text variant="callout" color="secondary">
                  {t('common.cancel')}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => void runShare()}
                accessibilityLabel={t('share.continue')}
                style={{ paddingVertical: theme.spacing.sm, paddingHorizontal: theme.spacing.xl, borderRadius: theme.radius.pill, backgroundColor: theme.colors.accent }}
              >
                <Text variant="callout" style={{ color: '#FFFFFF', fontWeight: '600' }}>
                  {t('share.continue')}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}

      {noteDraft ? (
        <View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 0,
            bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.32)',
            justifyContent: 'flex-end',
          }}
        >
          <View
            style={{
              margin: theme.spacing.lg,
              padding: theme.spacing.xxl,
              borderRadius: theme.radius.sheet,
              backgroundColor: theme.colors.surfacePrimary,
              borderWidth: 1,
              borderColor: theme.colors.separator,
            }}
          >
            <Text variant="headline">{t('note.title')}</Text>
            <TextInput
              value={noteDraft.text}
              onChangeText={(text) => setNoteDraft((draft) => (draft ? { ...draft, text } : draft))}
              placeholder={t('note.placeholder')}
              placeholderTextColor={theme.colors.textTertiary}
              multiline
              autoFocus
              accessibilityLabel={t('note.title')}
              style={[
                theme.type.body,
                {
                  marginTop: theme.spacing.md,
                  minHeight: 88,
                  padding: theme.spacing.lg,
                  borderRadius: theme.radius.sm,
                  backgroundColor: theme.colors.fill,
                  color: theme.colors.textPrimary,
                  textAlign: theme.textAlign,
                  writingDirection: theme.textAlign === 'right' ? 'rtl' : 'ltr',
                },
              ]}
            />
            <View style={{ flexDirection: theme.row, justifyContent: 'flex-end', marginTop: theme.spacing.lg, gap: theme.spacing.md }}>
              <Pressable onPress={() => setNoteDraft(null)} accessibilityLabel={t('common.cancel')} style={{ paddingVertical: theme.spacing.sm, paddingHorizontal: theme.spacing.lg }}>
                <Text variant="callout" color="secondary">
                  {t('common.cancel')}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  const text = noteDraft.text.trim();
                  if (text) {
                    addAnnotation(docKey, {
                      id: `an-${Date.now()}`,
                      kind: 'note',
                      page: noteDraft.page,
                      color: activeColor,
                      rects: [{ x: Math.min(0.86, noteDraft.at.x), y: Math.min(0.94, noteDraft.at.y), w: 0.1, h: 0.04 }],
                      text,
                      size: markSize,
                      createdAt: new Date().toISOString(),
                    });
                  }
                  setNoteDraft(null);
                }}
                accessibilityLabel={t('common.done')}
                style={{
                  paddingVertical: theme.spacing.sm,
                  paddingHorizontal: theme.spacing.xl,
                  borderRadius: theme.radius.pill,
                  backgroundColor: theme.colors.accent,
                }}
              >
                <Text variant="callout" style={{ color: '#FFFFFF', fontWeight: '600' }}>
                  {t('common.done')}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}

    </View>
  );
}

export default PdfReaderScreen;
