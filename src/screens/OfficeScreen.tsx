import React from 'react';
import { Image, NativeModules, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useI18n, useTheme } from '../design/ThemeProvider';
import { useInsets } from '../design/insets';
import { Text } from '../components/Text';
import { Icon } from '../components/Icon';
import type { DocumentItem } from '../data/types';

/**
 * Word, PowerPoint and Excel, read on the phone.
 *
 * The parsing happens in the native DocuraOffice module: a document is a zip of XML and Android
 * already carries an XML parser, so nothing is uploaded and no conversion engine is involved.
 * This screen draws the model it gets back: paragraphs with their runs, slides with their shapes
 * at their real positions, sheets as a grid.
 *
 * Read-only by design. A part of a file this build cannot draw is listed in one quiet line at the
 * bottom rather than dropped in silence, so an empty-looking slide can always be explained.
 */

type Run = { text: string; bold?: boolean; italic?: boolean; underline?: boolean; size?: number; color?: string };
type DocxBlock =
  | { type: 'paragraph'; style: string; align?: string; list?: boolean; level?: number; runs: Run[] }
  | { type: 'table'; rows: string[][] };
type SlideShape =
  | { type: 'text'; x: number; y: number; w: number; h: number; paragraphs: { runs: Run[]; align?: string }[] }
  | { type: 'image'; x: number; y: number; w: number; h: number; src: string }
  | { type: 'table'; x?: number; y?: number; w?: number; h?: number; rows: string[][] };
type OfficeModel =
  | { kind: 'docx'; blocks: DocxBlock[]; warnings: string[] }
  | { kind: 'pptx'; slides: { shapes: SlideShape[] }[]; slideWidth: number; slideHeight: number; warnings: string[] }
  | { kind: 'xlsx'; sheets: { name: string; columns: number; rows: { r: number; cells: { c: number; v: string }[] }[] }[]; warnings: string[] };

type OfficeModule = { open(uri: string): Promise<OfficeModel> };

/**
 * Arabic has to be drawn as Arabic.
 *
 * His documents are Arabic, and a paragraph of Arabic drawn with a left-to-right direction comes
 * out with its words and its punctuation in the wrong order, so a direction is chosen per
 * paragraph from the text itself rather than from the app's language.
 */
const ARABIC = /[\u0600-\u06FF]/;
const directionFor = (text: string) =>
  ARABIC.test(text) ? ({ writingDirection: 'rtl' as const, textAlign: 'right' as const }) : null;

const officeModule = (): OfficeModule | null =>
  (NativeModules as Record<string, OfficeModule | undefined>).DocuraOffice ?? null;

export function OfficeScreen({
  document,
  initialPage = 0,
  onClose,
  onPageChange,
}: {
  document: DocumentItem;
  initialPage?: number;
  onClose: () => void;
  onPageChange?: (page: number) => void;
}) {
  const theme = useTheme();
  const { t, n } = useI18n();
  const insets = useInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const [model, setModel] = React.useState<OfficeModel | null>(null);
  const [failure, setFailure] = React.useState<string | null>(null);
  const [position, setPosition] = React.useState(initialPage);

  React.useEffect(() => {
    const module = officeModule();
    if (!module) {
      setFailure(t('office.noEngine'));
      return;
    }
    let live = true;
    module
      .open(document.uri)
      .then((loaded) => {
        if (live) setModel(loaded);
      })
      .catch((error: unknown) => {
        if (!live) return;
        // The headline is a sentence he can read; the engine's own words ("error in opening zip
        // file") go underneath, where they help without being the first thing he sees.
        setFailure(t('office.failed'));
        if (error instanceof Error && error.message) {
          console.error('[docura] opening the Office file failed', error.message);
        }
      });
    return () => {
      live = false;
    };
    // t is stable enough; the file is what the open depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [document.uri]);

  const report = (page: number) => {
    if (page === position) return;
    setPosition(page);
    onPageChange?.(page);
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <View
        style={{
          paddingTop: insets.top + 8,
          paddingHorizontal: theme.spacing.lg,
          paddingBottom: theme.spacing.sm,
          flexDirection: theme.row,
          alignItems: 'center',
          gap: theme.spacing.md,
        }}
      >
        <Pressable onPress={onClose} accessibilityLabel={t('common.close')} style={{ padding: theme.spacing.sm }}>
          <Icon name={theme.isRTL ? 'chevronRight' : 'chevronLeft'} size={22} color={theme.colors.accent} strokeWidth={2.2} />
        </Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="footnote" numberOfLines={1} style={{ fontWeight: '600' }}>
            {document.name}
          </Text>
          <Text variant="caption2" color="secondary">
            {model?.kind === 'pptx'
              ? `${t('office.slide')} ${n(position + 1)} ${t('common.of')} ${n(model.slides.length)}`
              : model?.kind === 'docx'
                ? t('office.word')
                : model?.kind === 'xlsx'
                  ? t('office.sheet')
                  : t('office.opening')}
          </Text>
        </View>
      </View>

      {failure ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: theme.spacing.xxl }}>
          <Text variant="headline" style={{ textAlign: 'center' }}>
            {failure}
          </Text>
          <Text variant="footnote" color="secondary" style={{ textAlign: 'center', marginTop: theme.spacing.sm }}>
            {t('office.failedBody')}
          </Text>
        </View>
      ) : !model ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Text variant="headline" color="secondary">
            {t('office.opening')}
          </Text>
        </View>
      ) : model.kind === 'pptx' ? (
        <Slides model={model} width={windowWidth} onPage={report} initialPage={initialPage} />
      ) : model.kind === 'docx' ? (
        <Word model={model} width={windowWidth} height={windowHeight} onPage={report} />
      ) : (
        <SheetView model={model} width={windowWidth} />
      )}

      {model && model.warnings.length > 0 ? (
        <View
          style={{
            paddingHorizontal: theme.spacing.lg,
            paddingVertical: theme.spacing.sm,
            paddingBottom: insets.bottom + theme.spacing.sm,
            borderTopWidth: 1,
            borderTopColor: theme.colors.separator,
          }}
        >
          <Text variant="caption2" color="secondary">
            {`${t('office.leftOut')}: ${model.warnings.join(' ')}`}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** Slides, one per screen, turned with the same swipe as the reader. */
function Slides({
  model,
  width,
  initialPage,
  onPage,
}: {
  model: Extract<OfficeModel, { kind: 'pptx' }>;
  width: number;
  initialPage: number;
  onPage: (page: number) => void;
}) {
  const theme = useTheme();
  const insets = useInsets();
  const slideWidth = width;
  const slideHeight = Math.round((width * model.slideHeight) / model.slideWidth);
  const pointsToPx = slideWidth / (model.slideWidth / 12700);

  // The page the file was left on is restored once, by scrolling, not by the contentOffset prop.
  // contentOffset is re-applied whenever the screen renders, and turning a slide updates the
  // remembered page, so the pager was pulled back to the first slide as soon as it was turned.
  const pager = React.useRef<React.ComponentRef<typeof ScrollView>>(null);
  React.useEffect(() => {
    if (initialPage > 0) {
      pager.current?.scrollTo({ x: initialPage * slideWidth, animated: false });
    }
  }, [initialPage, slideWidth]);

  return (
    <ScrollView
      ref={pager}
      horizontal
      pagingEnabled
      showsHorizontalScrollIndicator={false}
      onMomentumScrollEnd={(event) => onPage(Math.round(event.nativeEvent.contentOffset.x / slideWidth))}
      style={{ flex: 1 }}
    >
      {model.slides.map((slide, slideIndex) => (
        <View key={slideIndex} style={{ width, paddingHorizontal: theme.spacing.sm, paddingVertical: theme.spacing.sm }}>
          <View
            style={{
              width: slideWidth - theme.spacing.sm * 2,
              height: slideHeight,
              backgroundColor: '#FFFFFF',
              borderRadius: theme.radius.sm,
              overflow: 'hidden',
              alignSelf: 'center',
            }}
          >
            {slide.shapes.map((shape, shapeIndex) => {
              const scaleX = (slideWidth - theme.spacing.sm * 2) / model.slideWidth;
              const box = {
                position: 'absolute' as const,
                left: (shape.x ?? 0) * scaleX,
                top: (shape.y ?? 0) * scaleX,
                width: (shape.w ?? 0) * scaleX,
                height: (shape.h ?? 0) * scaleX,
              };
              if (shape.type === 'image') {
                return <Image key={shapeIndex} source={{ uri: shape.src }} style={box} resizeMode="contain" />;
              }
              if (shape.type === 'table') {
                return (
                  <View key={shapeIndex} style={[box, { borderWidth: 0.5, borderColor: '#D8D8DC' }]}>
                    {shape.rows.map((row, rowIndex) => (
                      <View key={rowIndex} style={{ flexDirection: 'row', borderBottomWidth: 0.5, borderBottomColor: '#E4E4E8' }}>
                        {row.map((cell, cellIndex) => (
                          <Text key={cellIndex} variant="caption2" style={{ flex: 1, padding: 2 }} numberOfLines={2}>
                            {cell}
                          </Text>
                        ))}
                      </View>
                    ))}
                  </View>
                );
              }
              return (
                <View key={shapeIndex} style={[box, { justifyContent: 'center' }]}>
                  {shape.paragraphs.map((paragraph, paragraphIndex) => (
                    <Text
                      key={paragraphIndex}
                      style={{
                        ...(directionFor(paragraph.runs.map((run) => run.text).join(' ')) ?? {
                          textAlign: paragraph.align === 'ctr' ? 'center' : paragraph.align === 'r' ? 'right' : 'left',
                        }),
                        marginBottom: 2,
                      }}
                    >
                      {paragraph.runs.map((run, runIndex) => (
                        <Text
                          key={runIndex}
                          style={{
                            fontSize: Math.max(6, (run.size ?? 18) * pointsToPx),
                            fontWeight: run.bold ? '700' : '400',
                            fontStyle: run.italic ? 'italic' : 'normal',
                            color: run.color ?? '#111114',
                          }}
                        >
                          {run.text}
                        </Text>
                      ))}
                    </Text>
                  ))}
                </View>
              );
            })}
          </View>
        </View>
      ))}
      <View style={{ width: 0, height: insets.bottom }} />
    </ScrollView>
  );
}

/** Word: a flowing document. It scrolls; there are no invented page breaks. */
function Word({
  model,
  width,
  height,
  onPage,
}: {
  model: Extract<OfficeModel, { kind: 'docx' }>;
  width: number;
  height: number;
  onPage: (page: number) => void;
}) {
  const theme = useTheme();
  const insets = useInsets();

  const styleFor = (block: Extract<DocxBlock, { type: 'paragraph' }>) => {
    switch (block.style) {
      case 'title':
        return { variant: 'largeTitle' as const, size: 30, weight: '700' as const, marginTop: 8 };
      case 'heading1':
        return { variant: 'title2' as const, size: 24, weight: '700' as const, marginTop: 18 };
      case 'heading2':
        return { variant: 'headline' as const, size: 20, weight: '600' as const, marginTop: 14 };
      case 'heading3':
        return { variant: 'subhead' as const, size: 17, weight: '600' as const, marginTop: 12 };
      case 'quote':
        return { variant: 'callout' as const, size: 15, weight: '400' as const, marginTop: 8 };
      default:
        return { variant: 'callout' as const, size: 15, weight: '400' as const, marginTop: 8 };
    }
  };

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{
        paddingHorizontal: theme.spacing.xl,
        paddingBottom: insets.bottom + theme.spacing.xxxl,
      }}
      scrollEventThrottle={120}
      onScroll={(event) => {
        // A Word file has no pages of its own here: the position we remember is which screenful
        // of the document he was on, so the card can show roughly where he stopped.
        const page = Math.floor(event.nativeEvent.contentOffset.y / Math.max(1, height * 0.8));
        onPage(Math.max(0, page));
      }}
    >
      {model.blocks.map((block, index) => {
        if (block.type === 'table') {
          return (
            <View key={index} style={{ marginTop: theme.spacing.md, borderWidth: 0.5, borderColor: theme.colors.separator }}>
              {block.rows.map((row, rowIndex) => (
                <View key={rowIndex} style={{ flexDirection: theme.row, borderBottomWidth: 0.5, borderBottomColor: theme.colors.separator }}>
                  {row.map((cell, cellIndex) => (
                    <Text key={cellIndex} variant="caption1" style={{ flex: 1, padding: 4 }}>
                      {cell}
                    </Text>
                  ))}
                </View>
              ))}
            </View>
          );
        }
        const style = styleFor(block);
        const bullet = block.list ? '• ' : '';
        return (
          <Text
            key={index}
            variant={style.variant}
            style={{
              marginTop: style.marginTop,
              ...(directionFor(block.runs.map((run) => run.text).join(' ')) ?? {
                textAlign: block.align === 'center' ? 'center' : block.align === 'right' ? 'right' : 'left',
              }),
              ...(block.list ? { paddingStart: theme.spacing.lg * ((block.level ?? 0) + 1) } : null),
            }}
          >
            {bullet}
            {block.runs.map((run, runIndex) => (
              <Text
                key={runIndex}
                style={{
                  fontSize: run.size ? Math.max(9, run.size * 1.33) : style.size,
                  fontWeight: run.bold ? '700' : style.weight,
                  fontStyle: run.italic ? 'italic' : 'normal',
                  textDecorationLine: run.underline ? 'underline' : 'none',
                  color: run.color ?? theme.colors.textPrimary,
                }}
              >
                {run.text}
              </Text>
            ))}
          </Text>
        );
      })}
      <View style={{ height: width * 0.001 }} />
    </ScrollView>
  );
}

/** Excel: a readable grid, the values the file stores. */
function SheetView({ model, width }: { model: Extract<OfficeModel, { kind: 'xlsx' }>; width: number }) {
  const theme = useTheme();
  const insets = useInsets();
  const [sheetIndex, setSheetIndex] = React.useState(0);
  const sheet = model.sheets[sheetIndex];
  const columnWidth = Math.max(84, Math.round(width / 4));

  if (!sheet) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Text variant="headline" color="secondary">
          {model.warnings[0] ?? ''}
        </Text>
      </View>
    );
  }

  const rows = sheet.rows.slice().sort((a, b) => a.r - b.r);
  const columns = Math.max(1, sheet.columns);

  return (
    <View style={{ flex: 1 }}>
      {model.sheets.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: theme.spacing.lg, gap: theme.spacing.sm }}>
          {model.sheets.map((item, index) => (
            <Pressable
              key={item.name}
              onPress={() => setSheetIndex(index)}
              style={{
                paddingHorizontal: theme.spacing.md,
                paddingVertical: 6,
                borderRadius: theme.radius.pill,
                backgroundColor: index === sheetIndex ? theme.colors.accentSoft : theme.colors.fill,
              }}
            >
              <Text variant="caption1" color={index === sheetIndex ? 'accent' : 'secondary'}>
                {item.name}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator>
        <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + theme.spacing.xxl }}>
          {rows.map((row) => (
            <View key={row.r} style={{ flexDirection: 'row', borderBottomWidth: 0.5, borderBottomColor: theme.colors.separator }}>
              <View style={{ width: 40, justifyContent: 'center', alignItems: 'center' }}>
                <Text variant="caption2" color="tertiary">
                  {row.r + 1}
                </Text>
              </View>
              {Array.from({ length: columns }).map((_, column) => {
                const cell = row.cells.find((item) => item.c === column);
                return (
                  <View
                    key={column}
                    style={{ width: columnWidth, paddingHorizontal: 6, paddingVertical: 6, borderStartWidth: 0.5, borderStartColor: theme.colors.separator }}
                  >
                    <Text variant="caption1" numberOfLines={2}>
                      {cell?.v ?? ''}
                    </Text>
                  </View>
                );
              })}
            </View>
          ))}
        </ScrollView>
      </ScrollView>
    </View>
  );
}
