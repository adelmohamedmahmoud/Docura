import React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useI18n, useTheme } from '../design/ThemeProvider';
import { Screen } from '../components/Screen';
import { Text } from '../components/Text';
import { Glass } from '../components/Glass';
import { SearchField } from '../components/SearchField';
import { SectionHeader } from '../components/SectionHeader';
import { QuickAction } from '../components/QuickAction';
import { FileRow } from '../components/FileTile';
import { Thumbnail, kindColor, groupColor } from '../components/Thumbnail';
import { EmptyState } from '../components/EmptyState';
import { Sheet } from '../components/Sheet';
import { Avatar } from '../components/Avatar';
import { useLibrary } from '../state/libraryStore';
import { useSettings } from '../state/settingsStore';
import { favoriteDocuments, countByKind, recentDocuments } from '../services/libraryQuery';
import { summariseStorage } from '../services/storageStats';
import { formatBytes, formatRelativeDate, kindLabel, nameWithoutExtension } from '../services/format';
import { profile } from '../services/profile';
import { importPickedFiles } from '../services/libraryService';
import { activeDocuments } from '../services/trash';
import { scanAndImport } from '../services/scanImport';
import { pickDocuments } from '../services/filePicker';
import type { TabKey } from '../navigation/types';
import type { DocumentItem } from '../data/types';

export type HomeScreenProps = {
  onOpenSearch: () => void;
  onOpenDocument: (id: string) => void;
  onNavigate: (tab: TabKey) => void;
  /** Opens the file menu a long press asks for. */
  onFileActions?: (doc: DocumentItem) => void;
};

/** Today's date, with a plain fallback: a missing formatter must not take the screen down. */
function formatToday(locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  } catch {
    return new Date().toDateString();
  }
}

function greetingKey(hour: number) {
  if (hour < 12) return 'greeting.morning' as const;
  if (hour < 18) return 'greeting.afternoon' as const;
  return 'greeting.evening' as const;
}

export function HomeScreen({ onOpenSearch, onOpenDocument, onNavigate, onFileActions }: HomeScreenProps) {
  const theme = useTheme();
  const { t, n } = useI18n();
  const allDocuments = useLibrary((s) => s.documents);
  // A deleted document waits in the trash: it must not appear on the home screen.
  const documents = activeDocuments(allDocuments);
  const language = useSettings((s) => s.language);

  const recents = recentDocuments(documents, 6);
  const favorites = favoriteDocuments(documents).slice(0, 3);
  const stats = summariseStorage(documents);
  const kinds = countByKind(documents);
  const locale = language === 'ar' ? 'ar-EG' : 'en-US';
  const name = language === 'ar' ? profile.nameAr : profile.nameEn;
  const today = formatToday(locale);

  const [importing, setImporting] = React.useState(false);
  const [importFailure, setImportFailure] = React.useState<string | null>(null);

  /**
   * Import used to be a bare await chain: any rejection from the picker or the index escaped
   * the press handler, and a release build has no red box to catch it, so the app simply went
   * away. It now reports the reason on screen and in logcat instead of dying.
   */
  const handleImport = React.useCallback(async () => {
    if (importing) return;
    setImporting(true);
    try {
      const files = await pickDocuments();
      if (files.length > 0) await importPickedFiles(files);
    } catch (error: any) {
      console.error('[docura] import failed', error);
      setImportFailure(error?.message ? String(error.message) : String(error));
    } finally {
      setImporting(false);
    }
  }, [importing]);

  /**
   * Every quick action now does something. Before this, only Import had a handler and the other
   * six were dead taps, which is a large part of why the app felt like nothing worked: the first
   * row a person meets on the home screen answered six of its seven buttons with silence.
   */
  const quickActions = [
    { icon: 'plus' as const, label: t('home.import'), tint: theme.colors.accent, onPress: handleImport },
    { icon: 'file' as const, label: t('action.openPdf'), tint: kindColor('pdf'), onPress: () => onNavigate('browse') },
    { icon: 'merge' as const, label: t('action.convert'), tint: theme.colors.accent, onPress: () => onNavigate('tools') },
    {
      icon: 'scan' as const,
      label: t('action.scan'),
      tint: theme.colors.info,
      onPress: () => {
        void scanAndImport().then((result) => {
          // A phone without the scanner says so instead of opening a screen that cannot scan.
          if (!result.ok && result.reason === 'unavailable') setImportFailure(t('scan.unavailable'));
        });
      },
    },
    { icon: 'compress' as const, label: t('action.compress'), tint: theme.colors.success, onPress: () => onNavigate('tools') },
    { icon: 'pen' as const, label: t('action.create'), tint: theme.colors.warning, onPress: () => onNavigate('tools') },
    { icon: 'text' as const, label: t('action.extract'), tint: theme.colors.textSecondary, onPress: () => onNavigate('tools') },
  ];

  return (
    <View style={{ flex: 1 }}>
      <Screen>
      {/* Welcome */}
      <View style={{ paddingHorizontal: theme.spacing.xxl, flexDirection: theme.row, alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Text variant="footnote" color="secondary" style={{ marginBottom: 4 }}>
            {today}
          </Text>
          {/* Two lines, so a long name wraps instead of being cut off. */}
          <Text variant="largeTitle" numberOfLines={2}>
            {`${t(greetingKey(new Date().getHours()))}${t('common.listSeparator')}${name}`}
          </Text>
          <Text variant="subhead" color="secondary" style={{ marginTop: theme.spacing.xs }}>
            {t('home.subtitle')}
          </Text>
        </View>
        <Pressable onPress={() => onNavigate('settings')} accessibilityLabel={t('tab.settings')} style={{ marginStart: theme.spacing.lg }}>
          <Avatar name={name} />
        </Pressable>
      </View>

      <View style={{ height: theme.spacing.xxl }} />
      <SearchField placeholder={t('home.search')} editable={false} onPress={onOpenSearch} />

      {documents.length === 0 ? (
        <EmptyState icon="file" title={t('home.empty.title')} body={t('home.empty.body')} actionLabel={t('home.import')} onAction={handleImport} />
      ) : (
        <>
          {/* Recent — first shelf, as the brief orders it */}
          <View style={{ marginTop: theme.spacing.xxxl }}>
            <SectionHeader title={t('home.recent')} actionLabel={t('home.seeAll')} onAction={() => onNavigate('browse')} />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: theme.spacing.xxl, gap: theme.spacing.lg }}
            >
              {recents.map((doc) => (
                <Pressable
                  key={doc.id}
                  onPress={() => onOpenDocument(doc.id)}
                  onLongPress={() => onFileActions?.(doc)}
                  delayLongPress={500}
                  style={{ width: 122 }}
                  accessibilityLabel={doc.name}
                >
                  <Thumbnail kind={doc.kind} doc={doc} size={122} aspectRatio={0.95} />
                  <Text variant="footnote" numberOfLines={2} style={{ marginTop: theme.spacing.md, fontWeight: '500' }}>
                    {nameWithoutExtension(doc.name)}
                  </Text>
                  <Text variant="caption2" color="tertiary" numberOfLines={1} style={{ marginTop: 1 }}>
                    {formatRelativeDate(doc.modifiedAt, language)}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>

          {/* Quick actions */}
          <View style={{ marginTop: theme.spacing.xxxl }}>
            <SectionHeader title={t('home.quickActions')} />
            <View style={{ paddingHorizontal: theme.spacing.xxl, flexDirection: 'row', flexWrap: 'wrap', rowGap: theme.spacing.xxl }}>
              {quickActions.map((action) => (
                <View key={action.label} style={{ width: '25%' }}>
                  <QuickAction
                    icon={action.icon}
                    label={action.label}
                    tint={action.tint}
                    fluid
                    onPress={action.onPress}
                  />
                </View>
              ))}
            </View>
          </View>

          {/* Categories */}
          <View style={{ marginTop: theme.spacing.xxxl }}>
            <SectionHeader title={t('home.categories')} />
            <View style={{ paddingHorizontal: theme.spacing.xxl, flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.md }}>
              {kinds.slice(0, 6).map((entry) => (
                <View
                  key={entry.kind}
                  style={{
                    flexDirection: theme.row,
                    alignItems: 'center',
                    paddingHorizontal: theme.spacing.lg,
                    paddingVertical: theme.spacing.md,
                    borderRadius: theme.radius.pill,
                    backgroundColor: theme.colors.surfacePrimary,
                    borderWidth: 1,
                    borderColor: theme.colors.separator,
                  }}
                >
                  <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: kindColor(entry.kind), marginEnd: theme.spacing.sm }} />
                  <Text variant="footnote" style={{ fontWeight: '500' }}>
                    {kindLabel(entry.kind, language)}
                  </Text>
                  <Text variant="footnote" color="secondary" style={{ marginStart: 6 }}>
                    {n(entry.count)}
                  </Text>
                </View>
              ))}
            </View>
          </View>

          {/* Storage */}
          <View style={{ paddingHorizontal: theme.spacing.xxl, marginTop: theme.spacing.xxxl }}>
            <Glass cornerRadius={theme.radius.card} intensity="panel" style={{ padding: theme.spacing.xl }}>
              <View style={{ flexDirection: theme.row, alignItems: 'baseline', justifyContent: 'space-between' }}>
                <Text variant="footnote" color="secondary" style={{ fontWeight: '600' }}>
                  {t('home.storage')}
                </Text>
                <Text variant="footnote" color="secondary">
                  {formatBytes(stats.totalBytes, language)}
                </Text>
              </View>
              <View style={{ height: theme.spacing.lg }} />
              {/* Composition of the library, by kind — always a truthful whole. */}
              <View style={{ flexDirection: theme.row, height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: theme.colors.fill }}>
                {stats.byGroup
                  .filter((group) => group.bytes > 0)
                  .map((group) => (
                    <View key={group.group} style={{ flex: group.bytes, backgroundColor: groupColor(group.group), marginStart: 1 }} />
                  ))}
              </View>
              <View style={{ height: theme.spacing.lg }} />
              <View style={{ flexDirection: theme.row, gap: theme.spacing.xxl }}>
                <Stat label={t('home.documents')} value={n(stats.documentCount)} />
                <Stat label={kindLabel('pdf', language)} value={n(kinds.find((k) => k.kind === 'pdf')?.count ?? 0)} />
                <Stat label={t('home.favorites')} value={n(documents.filter((d) => d.favorite).length)} />
              </View>
            </Glass>
          </View>

          {/* Favorites */}
          {favorites.length > 0 ? (
            <View style={{ marginTop: theme.spacing.xxxl }}>
              <SectionHeader title={t('home.favorites')} actionLabel={t('home.seeAll')} onAction={() => onNavigate('favorites')} />
              <View
                style={{
                  marginHorizontal: theme.spacing.xxl,
                  borderRadius: theme.radius.card,
                  backgroundColor: theme.colors.surfacePrimary,
                  overflow: 'hidden',
                  borderWidth: 1,
                  borderColor: theme.colors.separator,
                }}
              >
                {favorites.map((doc, index) => (
                  <View key={doc.id}>
                    {index > 0 ? (
                      <View style={{ height: 0.5, backgroundColor: theme.colors.separator, marginStart: theme.spacing.xxl + 52 }} />
                    ) : null}
                    <FileRow
                      doc={doc}
                      onPress={() => onOpenDocument(doc.id)}
                      onLongPress={() => onFileActions?.(doc)}
                      showChevron
                    />
                  </View>
                ))}
              </View>
            </View>
          ) : null}
        </>
      )}
      </Screen>
      {importFailure ? (
        <Sheet title={t('home.importFailed.title')} onCancel={() => setImportFailure(null)}>
          <Text variant="callout" color="secondary" style={{ marginBottom: 6 }}>
            {t('home.importFailed.body')}
          </Text>
          <Text variant="footnote" color="tertiary">
            {importFailure}
          </Text>
        </Sheet>
      ) : null}
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const theme = useTheme();
  return (
    <View>
      <Text variant="headline" style={{ marginBottom: 1 }}>
        {value}
      </Text>
      <Text variant="caption1" color="secondary">
        {label}
      </Text>
    </View>
  );
}

export default HomeScreen;
