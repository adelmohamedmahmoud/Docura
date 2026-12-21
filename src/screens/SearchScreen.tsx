import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useI18n, useTheme } from '../design/ThemeProvider';
import { useInsets } from '../design/insets';
import { Text } from '../components/Text';
import { Icon } from '../components/Icon';
import { SearchField } from '../components/SearchField';
import { FileRow } from '../components/FileTile';
import { EmptyState } from '../components/EmptyState';
import { useLibrary } from '../state/libraryStore';
import { filterDocuments, sortDocuments } from '../services/libraryQuery';
import { activeDocuments } from '../services/trash';
import { countLabel } from '../i18n/plural';

export function SearchScreen({
  onClose,
  onOpenDocument,
  initialQuery = '',
}: {
  onClose: () => void;
  onOpenDocument: (id: string) => void;
  /** Only used by the preview harness to show a populated search screen. */
  initialQuery?: string;
}) {
  const theme = useTheme();
  const { t, n, language } = useI18n();
  const insets = useInsets();
  const documents = activeDocuments(useLibrary((s) => s.documents));
  const [query, setQuery] = useState(initialQuery);

  const results = useMemo(
    () => (query.trim() ? sortDocuments(filterDocuments(documents, { search: query }), 'date', 'desc') : []),
    [documents, query],
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background, paddingTop: insets.top + 8 }}>
      <View style={{ flexDirection: theme.row, alignItems: 'center', paddingHorizontal: theme.spacing.xxl }}>
        <Pressable onPress={onClose} accessibilityLabel={t('common.close')} style={{ padding: theme.spacing.sm }}>
          <Icon name={theme.isRTL ? 'chevronRight' : 'chevronLeft'} size={22} color={theme.colors.accent} strokeWidth={2.2} />
        </Pressable>
        <View style={{ flex: 1 }}>
          {/* Focused on open: the screen exists to take a query, and a field that needs a second
              tap before it accepts typing reads as a search that does nothing. */}
          <SearchField value={query} placeholder={t('home.search')} onChangeText={setQuery} autoFocus />
        </View>
      </View>

      {documents.length === 0 ? (
        // An empty library answers every query with nothing, which reads as a broken search.
        // Say why instead.
        <EmptyState icon="search" title={t('search.noLibrary.title')} body={t('search.noLibrary.body')} />
      ) : query.trim() === '' ? (
        <EmptyState icon="search" title={t('search.empty.title')} body={t('search.empty.body')} />
      ) : results.length === 0 ? (
        <EmptyState icon="search" title={t('search.noResults.title')} body={t('search.noResults.body')} />
      ) : (
        <ScrollView contentContainerStyle={{ paddingTop: theme.spacing.lg, paddingBottom: insets.bottom + 40 }}>
          <Text variant="footnote" color="secondary" style={{ paddingHorizontal: theme.spacing.xxl, marginBottom: theme.spacing.sm }}>
            {countLabel(language, results.length, n)}
          </Text>
          <View
            style={{
              marginHorizontal: theme.spacing.xxl,
              borderRadius: theme.radius.card,
              backgroundColor: theme.colors.surfacePrimary,
              borderWidth: 1,
              borderColor: theme.colors.separator,
              overflow: 'hidden',
            }}
          >
            {results.map((doc, index) => (
              <View key={doc.id}>
                {index > 0 ? (
                  <View style={{ height: 0.5, backgroundColor: theme.colors.separator, marginStart: theme.spacing.xxl + 52 }} />
                ) : null}
                <FileRow doc={doc} onPress={() => onOpenDocument(doc.id)} showChevron />
              </View>
            ))}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

export default SearchScreen;
