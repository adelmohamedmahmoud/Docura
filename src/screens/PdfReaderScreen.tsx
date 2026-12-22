import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, PanResponder, PixelRatio, Pressable, ScrollView, TextInput, View, useWindowDimensions } from 'react-native';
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

/**
 * The page bitmap, on its own.
 *
 * It is memoised on purpose: while a finger is moving the reader re-renders on every frame to
 * draw the ink, and without this the bitmap was redrawn with it, which is what made the stroke
 * lag behind the hand.
 */
const PageBitmap = React.memo(function PageBitmap({ uri }: { uri: string }) {
  return <Image source={{ uri }} style={{ width: '100%', height: '100%', objectFit: 'contain' }} resizeMode="contain" />;
});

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
  // The pen and colour row is its own layer: it floats over the page and the reader can put it
  // away, so the page is full width while reading and the row is one tap away when writing.
  const [toolsOpen, setToolsOpen] = useState(false);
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
  const toolsOpenRef = useRef(toolsOpen);
  toolsOpenRef.current = toolsOpen;
  // The chrome never puts itself away. It used to hide two seconds after it appeared, which took
  // the pen row with it while he was reaching for it and left a page turn with nothing on screen
  // to say which page he was on. One tap on the page toggles it, and it stays as he left it.
  const scheduleHide = () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
  };

  useEffect(() => {
    if (previewShare === 'notice') setShareNotice(t('share.noEngine'));
  }, [previewShare]);

  useEffect(() => {
    if (previewNote) setNoteDraft({ page: 0, at: { x: 0.2, y: 0.3 }, text: '' });
  }, [previewNote]);

  useEffect(
    () => () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    },
    [],
  );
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
  /**
   * Pages are rendered at the screen's real pixel density, not at one bitmap pixel per point.
   * A phone at 3x is 3 device pixels per point, so a page rendered at the point width was drawn
   * from a bitmap a third of the screen's resolution and scaled up: soft text and blurry lines,
   * which is what he meant by the quality not being like the original.
   */
  const pixelRatio = Math.max(2, Math.min(3, PixelRatio.get() || 2));
  const [zoom, setZoom] = useState(1);
  /**
   * A pinch scales the pages while the fingers are down and the reader commits the result on
   * release. Scaling the layout every frame re-rendered every page, which is what made a pinch
   * feel like it was snapping between two levels instead of following the hand.
   */
  const [pinchScale, setPinchScale] = useState(1);
  const pinchScaleRef = useRef(1);
  pinchScaleRef.current = pinchScale;
  const pinchStart = useRef({ distance: 0, zoom: 1 });
  const pageBoxWidth = Math.round(pageWidth * zoom);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  // A page is re-rendered at the higher density when the user zooms, so zoom sharpens the page
  // instead of stretching the bitmap that was already there.
  const firstZoomRun = useRef(true);
  useEffect(() => {
    // On mount there is nothing to invalidate: doing it here wiped the page that had just been
    // prepared and left a blank page under the reader's chrome.
    if (firstZoomRun.current) {
      firstZoomRun.current = false;
      return;
    }
    source.invalidate?.();
    attemptedPages.current.clear();
    setPrepared((value) => value + 1);
  }, [zoom, source]);

  /**
   * The page he stopped on is restored once, when the reader opens.
   *
   * This used to run whenever the document's last page changed, and turning a page writes that
   * page. So a swipe from page one set the last page to two, which re-ran this effect and sent the
   * reader to the end of the document: one swipe landed on page three. It also restores the exact
   * page now instead of the end of the file, which is only the same thing for the last page.
   */
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current) return undefined;
    if (initialPage <= 0) {
      restored.current = true;
      return undefined;
    }
    let tries = 0;
    let timer: ReturnType<typeof setTimeout>;
    const jump = () => {
      const offset = pageOffsets.current[initialPage];
      if (typeof offset === 'number') {
        restored.current = true;
        turnGuard.current = Date.now() + 600;
        setCurrent(initialPage);
        scrollRef.current?.scrollTo({ y: Math.max(0, offset - 8), animated: false });
        return;
      }
      tries += 1;
      if (tries > 10) {
        restored.current = true;
        scrollRef.current?.scrollToEnd({ animated: false });
        return;
      }
      timer = setTimeout(jump, 120);
    };
    timer = setTimeout(jump, 120);
    return () => clearTimeout(timer);
  }, [initialPage]);

  /**
   * Asks the engine for the pages the reader is about to show.
   *
   * The native renderer is lazy: page() returns null until prepare() has produced the bitmap.
   * Without this the reader mounted with the right document and drew empty boxes, which looks
   * exactly like a document that failed to open.
   */
  // One state update per frame, not one per touch event: the ink has to keep up with the finger
  // without re-rendering the page bitmap behind it.
  const pendingPoint = useRef<Record<number, { x: number; y: number } | null>>({});
  const frameHandle = useRef<Record<number, number | null>>({});
  const [prepared, setPrepared] = useState(0);
  // A page that failed once is not retried on every render: that would spin.
  const attemptedPages = useRef(new Set<number>());
  useEffect(() => {
    const prepare = source.prepare?.bind(source);
    if (!prepare) return undefined;
    let live = true;
    const wanted = [current, current + 1, current + 2, current - 1].filter(
      (index) => index >= 0 && index < source.pageCount && !attemptedPages.current.has(index),
    );
    void (async () => {
      for (const index of wanted) {
        if (source.page(index)) continue;
        attemptedPages.current.add(index);
        try {
          await prepare(index, Math.round(pageBoxWidth * pixelRatio));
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
  }, [current, source, pageBoxWidth, pixelRatio, prepared]);

  // A page whose bitmap never arrived must not stay a white void. The reader asks again for the
  // page it is showing a few times; without this one failed render left a blank sheet under the
  // chrome that looked exactly like a document that had lost its content.
  const pageRetries = useRef(0);
  useEffect(() => {
    pageRetries.current = 0;
  }, [current]);
  useEffect(() => {
    if (source.page(current)) return undefined;
    if (pageRetries.current >= 3) return undefined;
    const timer = setTimeout(() => {
      if (source.page(current)) return;
      pageRetries.current += 1;
      attemptedPages.current.delete(current);
      setPrepared((value) => value + 1);
    }, 2500);
    return () => clearTimeout(timer);
  }, [current, prepared, source]);

  // Where each page sits inside the scroll content, so a page turn can scroll to it and a
  // stroke can be mapped back to page coordinates.
  const pageOffsets = useRef<Record<number, number>>({});
  const pageNodes = useRef<Record<number, { measureInWindow: (cb: (x: number, y: number, width: number, height: number) => void) => void } | null>>({});
  const pageOrigins = useRef<Record<number, { x: number; y: number; width: number; height: number }>>({});
  const measurePage = (index: number) => {
    const node = pageNodes.current[index];
    node?.measureInWindow((x, y, width, height) => {
      pageOrigins.current[index] = { x, y, width, height };
    });
  };

  const turnGuard = useRef(0);
  const goToPage = (index: number) => {
    const next = Math.min(source.pageCount - 1, Math.max(0, index));
    // While a turn is scrolling, the scroll events must not vote on which page this is: the
    // animated scroll passes through other pages and used to move the reader past the one asked
    // for.
    turnGuard.current = Date.now() + 900;
    setCurrent(next);
    setReaderPage(next);
    onPageChange?.(next);
    const offset = pageOffsets.current[next];
    if (typeof offset === 'number') scrollRef.current?.scrollTo({ y: Math.max(0, offset - 8), animated: true });
  };

  const toolRef = useRef(tool);
  toolRef.current = tool;
  const currentRef = useRef(current);
  currentRef.current = current;
  const goToPageRef = useRef(goToPage);
  goToPageRef.current = goToPage;

  /**
   * A horizontal drag turns the page.
   *
   * The reader used to leave every touch to the annotation layer, so a swipe drew a stroke
   * instead of turning the page and the user could not get past page one. The pager is claimed
   * only for a clearly horizontal drag, only while reading (no drawing tool chosen) and only at
   * fit width, where there is nothing to pan sideways.
   */
  const swipe = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (event, gesture) =>
        event.nativeEvent.touches.length === 1 &&
        toolRef.current === 'read' &&
        // A zoomed page pans sideways with one finger, so a turn only happens at fit width.
        zoomRef.current <= 1.01 &&
        Math.abs(gesture.dx) > 14 &&
        Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.5,
      onPanResponderRelease: (_event, gesture) => {
        if (gesture.dx <= -46) goToPageRef.current(currentRef.current + 1);
        else if (gesture.dx >= 46) goToPageRef.current(currentRef.current - 1);
      },
    }),
  );

  /**
   * A pinch follows the fingers.
   *
   * Two fingers are never a mark and never a page turn: they scale the pages while they are down,
   * and on release the reader renders the page again at the density it landed on, so the zoom
   * stays sharp instead of magnifying one bitmap. Zoom runs from fit-width to 4x.
   */
  const pinch = useRef(
    PanResponder.create({
      onStartShouldSetPanResponderCapture: (event) => event.nativeEvent.touches.length === 2,
      onMoveShouldSetPanResponderCapture: (event) => event.nativeEvent.touches.length === 2,
      onPanResponderGrant: (event) => {
        const [first, second] = event.nativeEvent.touches;
        if (!first || !second) return;
        pinchStart.current = {
          distance: Math.hypot(first.pageX - second.pageX, first.pageY - second.pageY),
          zoom: zoomRef.current,
        };
      },
      onPanResponderMove: (event) => {
        const [first, second] = event.nativeEvent.touches;
        if (!first || !second || pinchStart.current.distance <= 0) return;
        const distance = Math.hypot(first.pageX - second.pageX, first.pageY - second.pageY);
        const scale = distance / pinchStart.current.distance;
        setPinchScale(Math.min(4, Math.max(0.5, scale)));
      },
      onPanResponderRelease: () => {
        const landed = Math.min(4, Math.max(1, pinchStart.current.zoom * pinchScaleRef.current));
        setPinchScale(1);
        if (Math.abs(landed - zoomRef.current) > 0.03) setZoom(landed);
      },
      onPanResponderTerminate: () => setPinchScale(1),
    }),
  );

  /** Double tap zooms to 2x and back; the page is re-rendered at that density. */
  const lastTap = useRef(0);
  const onPageTap = () => {
    const now = Date.now();
    if (now - lastTap.current < 320) {
      lastTap.current = 0;
      setZoom((value) => (value === 1 ? 2 : 1));
      return;
    }
    lastTap.current = now;
    setChrome((value) => !value);
    scheduleHide();
  };

  /**
   * Which page the viewport is showing, read from where each page actually sits.
   *
   * This used to divide the offset by the content height, which assumes every page is the same
   * height and clamps to the last page once the scroll reaches the bottom: one swipe from page
   * one landed on page three. The offsets are measured on layout, so they hold for pages of
   * different heights and for a scroll that overshoots.
   */
  const indexAt = (offsetY: number, viewportHeight: number) => {
    let found = 0;
    for (let index = 0; index < source.pageCount; index += 1) {
      const top = pageOffsets.current[index];
      if (typeof top !== 'number') continue;
      if (offsetY + viewportHeight * 0.35 >= top) found = index;
    }
    return found;
  };

  const handleScroll = (offsetY: number, viewportHeight: number, _contentHeight: number) => {
    if (Date.now() < turnGuard.current) return;
    const index = indexAt(offsetY, viewportHeight);
    if (index !== current) {
      setCurrent(index);
      setReaderPage(index);
      onPageChange?.(index);
    }
  };

  return (
    // Two responders cannot share one view: spreading both sets of handlers lets the second
    // overwrite the first, which is exactly what happened to the pinch. The pinch sits on an
    // outer view and the page turn on the one inside it, so both are live.
    <View style={{ flex: 1 }} {...pinch.current.panHandlers}>
    <View
      style={{ flex: 1, backgroundColor: theme.scheme === 'dark' ? '#0B0B0C' : '#E8E8EC' }}
      {...swipe.current.panHandlers}
    >
      <Pressable onPress={onPageTap} style={{ flex: 1 }}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{ paddingTop: insets.top + 64, paddingBottom: insets.bottom + 96, alignItems: 'center' }}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={(event) =>
          handleScroll(
            event.nativeEvent.contentOffset.y,
            event.nativeEvent.layoutMeasurement.height,
            event.nativeEvent.contentSize.height,
          )
        }
      >
        <View style={{ transform: [{ scale: pinchScale }] }}>
        {Array.from({ length: source.pageCount }).map((_, index) => {
          const page = source.page(index);
          const boxWidth = pageBoxWidth;
          const boxHeight = Math.round(pageBoxWidth / pageAspect(index));
          const pageAnnotations = annotations.filter((annotation) => annotation.page === index);
          /**
           * Screen point to page point.
           *
           * locationX/locationY are relative to whichever view the touch landed on, so a stroke
           * that started on top of an existing mark was measured from that mark and the line
           * landed somewhere else entirely. The touch's window position minus the page's own
           * window position is the only mapping that stays right at any zoom, on any page, and
           * while the page is scrolled.
           */
          const toPage = (pageX: number, pageY: number) => {
            const origin = pageOrigins.current[index];
            const width = origin?.width || boxWidth;
            const height = origin?.height || boxHeight;
            const x = origin ? (pageX - origin.x) / width : pageX / width;
            const y = origin ? (pageY - origin.y) / height : pageY / height;
            return { x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) };
          };
          const drawing = tool !== 'read';
          const responder = PanResponder.create({
            // Reading never draws: the page only claims touches once a tool is chosen.
            onStartShouldSetPanResponder: (event) => drawing && event.nativeEvent.touches.length === 1,
            onMoveShouldSetPanResponder: (event) => drawing && event.nativeEvent.touches.length === 1,
            onPanResponderGrant: (event) => {
              measurePage(index);
              const point = toPage(event.nativeEvent.pageX, event.nativeEvent.pageY);
              setDrag({ page: index, start: point, current: point, path: [point] });
            },
            onPanResponderMove: (event) => {
              pendingPoint.current[index] = toPage(event.nativeEvent.pageX, event.nativeEvent.pageY);
              if (frameHandle.current[index] != null) return;
              frameHandle.current[index] = requestAnimationFrame(() => {
                frameHandle.current[index] = null;
                const point = pendingPoint.current[index];
                if (!point) return;
                setDrag((value) =>
                  value && value.page === index
                    ? { ...value, current: point, path: [...value.path, point] }
                    : value,
                );
              });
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

                if (tool === 'pen' || activeKind === 'ink') {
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
          const pageHeight = Math.round(pageBoxWidth / pageAspect(index));
          return (
            // The viewport box stays one screen wide; when the page is zoomed it is the page
            // inside that pans sideways, so a zoomed page can be read across without the pager
            // fighting it.
            <View
              key={index}
              onLayout={(event) => {
                pageOffsets.current[index] = event.nativeEvent.layout.y;
              }}
              style={{
                width: pageWidth,
                height: pageHeight,
                marginBottom: 8,
                overflow: 'hidden',
                ...(theme.scheme === 'light'
                  ? { shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } }
                  : {}),
              }}
            >
            <ScrollView
              horizontal
              scrollEnabled={zoom > 1}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ width: pageBoxWidth, height: pageHeight }}
            >
            <View
              ref={(node) => {
                pageNodes.current[index] = node as unknown as {
                  measureInWindow: (cb: (x: number, y: number, width: number, height: number) => void) => void;
                } | null;
              }}
              onLayout={() => measurePage(index)}
              style={{
                width: pageBoxWidth,
                height: pageHeight,
                overflow: 'hidden',
                backgroundColor: '#FFFFFF',
              }}
            >
              {page ? (
                <PageBitmap uri={page.uri} />
              ) : (
                <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                  <Text
                    variant="caption1"
                    color="secondary"
                    accessibilityLabel={`page ${index + 1} of ${source.pageCount}`}
                  >
                    {`${n(index + 1)} ${t('common.of')} ${n(source.pageCount)}`}
                  </Text>
                </View>
              )}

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

                {drag && drag.page === index && (tool === 'pen' || activeKind === 'ink') && drag.path.length > 1 ? (
                  <Svg
                    pointerEvents="none"
                    width={boxWidth}
                    height={boxHeight}
                    style={{ position: 'absolute', left: 0, top: 0 }}
                  >
                    <Polyline
                      points={drag.path.map((point) => `${point.x * boxWidth},${point.y * boxHeight}`).join(' ')}
                      fill="none"
                      stroke={activeColor}
                      strokeWidth={Math.max(1.5, (markSize ?? 0.006) * boxWidth)}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </Svg>
                ) : null}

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

                {drag && drag.page === index && activeKind !== 'ink' && tool !== 'pen' ? (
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
            </ScrollView>
            </View>
          );
        })}
        </View>
      </ScrollView>
      </Pressable>
    </View>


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
                  {`${n(current + 1)} ${t('common.of')} ${n(source.pageCount)}${
                    zoom > 1.02 ? ` · ${Math.round(zoom * 100)}%` : ''
                  }`}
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
                    onPress={() => goToPage(index)}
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
      {/* The pen and colour row and its one control live outside the chrome: once he opens the
          row it stays until he closes it, whatever the chrome is doing. */}
        {/* The pen and colour row, floating over the page and only while it is asked for. */}
        {toolsOpen ? (
        <Glass
          cornerRadius={theme.radius.pill}
          intensity="panel"
          style={{
            position: 'absolute',
            bottom: insets.bottom + 70,
            left: theme.spacing.md,
            right: theme.spacing.md,
            paddingVertical: theme.spacing.sm,
          }}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{
              flexDirection: theme.row,
              alignItems: 'center',
              paddingHorizontal: theme.spacing.md,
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
              { key: 'read', icon: 'move' },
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
          </ScrollView>
        </Glass>
        ) : null}

        {/* The one control for the pen row: it floats beside the page strip, so the row is
            always one tap away and the page keeps the full width when it is put away. */}
        <Glass
          cornerRadius={theme.radius.pill}
          intensity="panel"
          style={{
            position: 'absolute',
            bottom: insets.bottom + 74,
            [theme.isRTL ? 'left' : 'right']: theme.spacing.md,
            padding: theme.spacing.xs,
          }}
        >
          <Pressable
            onPress={() => {
              setToolsOpen((open) => {
                if (open) setTool('read');
                return !open;
              });
            }}
            accessibilityRole="button"
            accessibilityLabel={toolsOpen ? t('reader.hideTools') : t('reader.showTools')}
            accessibilityState={{ expanded: toolsOpen }}
            style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon
              name={toolsOpen ? 'close' : 'pen'}
              size={19}
              color={toolsOpen ? theme.colors.accent : theme.colors.textPrimary}
              strokeWidth={2}
            />
          </Pressable>
        </Glass>


      {/* The page you are on, on screen whenever the chrome has put itself away. The header says
          it while the header is there; with nothing on screen a page turn was indistinguishable
          from a reader that had lost the document. */}
      {chrome ? null : (
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + 26, alignItems: 'center' }}>
          <View
            style={{
              paddingHorizontal: theme.spacing.md,
              paddingVertical: 6,
              borderRadius: theme.radius.pill,
              backgroundColor: theme.scheme === 'dark' ? 'rgba(18,18,20,0.78)' : 'rgba(255,255,255,0.86)',
            }}
          >
            <Text
              variant="caption2"
              style={{ fontWeight: '600' }}
              accessibilityLabel={`صفحة ${current + 1} من ${source.pageCount} · page ${current + 1} of ${source.pageCount}`}
            >
              {`${current + 1} / ${source.pageCount}`}
            </Text>
          </View>
        </View>
      )}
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
        // Through the shared sheet, so the note box lifts over the keyboard exactly like the
        // folder dialog does. It used to be its own overlay and had the same bug.
        <Sheet
          title={t('note.title')}
          onCancel={() => setNoteDraft(null)}
          actions={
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
                minHeight: theme.control.md,
                justifyContent: 'center',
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
          }
        >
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
        </Sheet>
      ) : null}

    </View>
  );
}

export default PdfReaderScreen;
