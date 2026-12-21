/**
 * DOCURA web preview harness.
 *
 * It renders the real application components (the same files Metro bundles for
 * Android) through react-native-web, so screenshots reflect the shipped UI. Only the
 * navigation host differs: the app uses React Navigation, this harness holds the
 * active tab in state and feeds the same <TabBar />.
 */
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { View } from 'react-native';
import { ThemeProvider } from '../src/design/ThemeProvider';
import { InsetsProvider } from '../src/design/insets';
import { useSettings } from '../src/state/settingsStore';
import { useLibrary } from '../src/state/libraryStore';
import { fixtureDocuments, fixtureFolders } from '../src/data/fixtures';
import { TabBar } from '../src/navigation/TabBar';
import { HomeScreen } from '../src/screens/HomeScreen';
import { BrowseScreen } from '../src/screens/BrowseScreen';
import { ToolsScreen } from '../src/screens/ToolsScreen';
import { FavoritesScreen } from '../src/screens/FavoritesScreen';
import { SettingsScreen } from '../src/screens/SettingsScreen';
import { SearchScreen } from '../src/screens/SearchScreen';
import { PdfReaderScreen } from '../src/screens/PdfReaderScreen';
import { useAnnotations } from '../src/state/annotationStore';
import { ColorPicker } from '../src/components/ColorPicker';
import type { PdfPageSource } from '../src/services/pdfEngine';
import type { TabKey } from '../src/navigation/types';

const params = new URLSearchParams(window.location.search);
const pick = <T extends string>(key: string, allowed: readonly T[], fallback: T): T => {
  const value = params.get(key) as T | null;
  return value && allowed.includes(value) ? value : fallback;
};

const screen = pick('screen', ['home', 'browse', 'tools', 'favorites', 'settings', 'search', 'reader'] as const, 'home');
const docKey = pick('doc', ['text', 'arabic', 'scanned', 'large', 'landscape', 'narrow'] as const, 'arabic');

/**
 * Preview page sources: real PDFs from assets/sample-docs, rasterised with
 * pdftoppm. They stand in for the native renderer so the reader's own behaviour can
 * be inspected; the native renderer itself is not exercised here.
 */
const PREVIEW_DOCS: Record<string, { title: string; pages: number; prefix: string; suffix: string; w?: number; h?: number }> = {
  text: { title: 'DOCURA sample document.pdf', pages: 3, prefix: '/pages/text-', suffix: '.png' },
  arabic: { title: 'محاضرات تحليل النظم.pdf', pages: 2, prefix: '/pages/arabic-', suffix: '.png' },
  scanned: { title: 'INVOICE 2026-001.pdf', pages: 2, prefix: '/pages/scanned-', suffix: '.png' },
  large: { title: 'Large document - 120 pages.pdf', pages: 3, prefix: '/pages/large-00', suffix: '.png' },
  landscape: { title: 'Landscape page.pdf', pages: 1, prefix: '/pages/landscape-', suffix: '.png', w: 842, h: 595 },
  narrow: { title: 'Narrow page.pdf', pages: 1, prefix: '/pages/narrow-', suffix: '.png', w: 420, h: 595 },
};

function previewSource(key: string): PdfPageSource {
  const spec = PREVIEW_DOCS[key] ?? PREVIEW_DOCS.arabic!;
  return {
    id: `preview-${key}`,
    title: spec.title,
    pageCount: spec.pages,
    identity: `h:${key}`,
    page: (index) =>
      index >= 0 && index < spec.pages
        ? { index, uri: `${spec.prefix}${index + 1}${spec.suffix}`, widthPt: spec.w ?? 595, heightPt: spec.h ?? 842 }
        : null,
  };
}

const readerPage = Number(params.get('page') ?? 0);

// Seeded annotations so the overlay geometry can be reviewed in a still render.
if (params.get('annotations') === '1') {
  useAnnotations.setState({
    byDocument: {
      'h:arabic': {
        past: [],
        future: [],
        present: [
          { id: 'an-1', kind: 'highlight', page: 0, color: '#FFD60A', rects: [{ x: 0.09, y: 0.163, w: 0.82, h: 0.022 }], createdAt: '2026-12-21T00:00:00.000Z' },
          { id: 'an-2', kind: 'highlight', page: 0, color: '#0A84FF', rects: [{ x: 0.09, y: 0.238, w: 0.82, h: 0.022 }], createdAt: '2026-12-21T00:01:00.000Z' },
          { id: 'an-3', kind: 'underline', page: 0, color: '#FF453A', rects: [{ x: 0.34, y: 0.4, w: 0.57, h: 0.004 }], createdAt: '2026-12-21T00:02:00.000Z' },
          {
            id: 'an-4',
            kind: 'ink',
            page: 0,
            color: '#0A84FF',
            rects: [],
            size: 0.011,
            strokes: [
              Array.from({ length: 26 }, (_, i) => ({ x: 0.2 + i * 0.022, y: 0.52 + Math.sin(i / 2.4) * 0.028 })),
              Array.from({ length: 14 }, (_, i) => ({ x: 0.62 + i * 0.012, y: 0.47 + i * 0.006 })),
            ],
            createdAt: '2026-12-21T00:03:00.000Z',
          },
        ],
      },
    },
  });
}
const themeMode = pick('theme', ['light', 'dark', 'system'] as const, 'light');
const glassMode = pick('glass', ['standard', 'liquid', 'adaptive'] as const, 'liquid');
const language = pick('lang', ['ar', 'en'] as const, 'ar');
const accent = pick('accent', ['blue', 'purple', 'teal', 'green', 'orange', 'pink', 'graphite'] as const, 'blue');
const apiLevel = Number(params.get('api') ?? 34);
const empty = params.get('docs') === '0';

useSettings.setState({
  themeMode,
  glassMode,
  language,
  accent,
  deviceApiLevel: apiLevel,
  reduceMotion: params.get('reduce') === '1',
  reduceTransparency: params.get('transparency') === '0',
  batterySaver: params.get('battery') === '1',
  viewMode: params.get('view') === 'list' ? 'list' : 'grid',
  // A chosen download folder, for the sheet that shows where a file will land.
  downloadFolder:
    params.get('folder') && params.get('folder') !== 'downloads'
      ? { uri: 'content://com.android.externalstorage.documents/tree/primary%3ADocuments', name: params.get('folder')! }
      : null,
  hydrated: true,
});

useLibrary.setState({
  documents: empty ? [] : fixtureDocuments,
  folders: empty ? [] : fixtureFolders,
  deviceCapacityBytes: 128 * 1000 * 1000 * 1000,
});

// `?scroll=900` scrolls the screen's scroll container, so a lower section can be
// reviewed without a device. Preview-only affordance.
const scrollBy = Number(params.get('scroll') ?? 0);
if (scrollBy > 0) {
  window.setTimeout(() => {
    const candidates = Array.from(document.querySelectorAll('#root div')) as HTMLElement[];
    const scroller = candidates.find((el) => el.scrollHeight > el.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(el).overflowY));
    if (scroller) scroller.scrollTop = scrollBy;
  }, 400);
}

document.documentElement.lang = language;
document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';

function Shell() {
  const [tab, setTab] = useState<TabKey>(screen === 'search' || screen === 'reader' ? 'home' : screen);

  const body =
    screen === 'reader' ? (
      <>
        <PdfReaderScreen
          source={previewSource(docKey)}
          initialPage={readerPage}
          onClose={() => undefined}
          chromeSticky={params.get('chrome') === '1'}
          previewNote={params.get('note') === '1'}
          previewDownload={
            params.get('download') === 'sheet' ? 'sheet' : params.get('download') === 'done' ? 'done' : false
          }
          previewShare={
            params.get('share') === 'warning' ? 'warning' : params.get('share') === 'notice' ? 'notice' : false
          }
        />
        {params.get('picker') === '1' ? (
          <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
            <ColorPicker
              value="#7A3E9D"
              recent={['#FFD60A', '#0A84FF', '#30D158', '#FF453A', '#7A3E9D']}
              onChange={() => undefined}
              onClose={() => undefined}
            />
          </View>
        ) : null}
      </>
    ) : screen === 'search' ? (
      <SearchScreen
        onClose={() => undefined}
        onOpenDocument={() => undefined}
        initialQuery={params.get('q') ?? ''}
      />
    ) : tab === 'home' ? (
      <HomeScreen onOpenSearch={() => undefined} onOpenDocument={() => undefined} onNavigate={setTab} />
    ) : tab === 'browse' ? (
      <BrowseScreen onOpenDocument={() => undefined} />
    ) : tab === 'tools' ? (
      <ToolsScreen
          previewPrompt={params.get('prompt') === '1'}
          previewCompress={
            params.get('compress') === 'short'
              ? 'short'
              : params.get('compress') === 'met'
                ? 'met'
                : params.get('compress') === '1'
                  ? 'open'
                  : false
          }
        />
    ) : tab === 'favorites' ? (
      <FavoritesScreen onOpenDocument={() => undefined} />
    ) : (
      <SettingsScreen />
    );

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }}>{body}</View>
      {screen === 'search' || screen === 'reader' ? null : (
        <TabBar active={tab} onSelect={setTab} onSearch={() => undefined} />
      )}
    </View>
  );
}

function Root() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
    if (fonts) fonts.ready.then(() => setReady(true));
    else setReady(true);
  }, []);

  return (
    <InsetsProvider value={{ top: 54, bottom: 30 }}>
      <ThemeProvider>{ready ? <Shell /> : null}</ThemeProvider>
    </InsetsProvider>
  );
}

createRoot(document.getElementById('root')!).render(<Root />);
