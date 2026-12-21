import React from 'react';
import { View } from 'react-native';
import { useI18n, useTheme } from '../design/ThemeProvider';
import { Screen } from '../components/Screen';
import { Text } from '../components/Text';
import { FileRow } from '../components/FileTile';
import { EmptyState } from '../components/EmptyState';
import { documentCountLabel } from '../i18n/plural';
import { useLibrary } from '../state/libraryStore';
import { favoriteDocuments } from '../services/libraryQuery';
import { activeDocuments } from '../services/trash';
import type { DocumentItem } from '../data/types';

export function FavoritesScreen({
  onOpenDocument,
  onFileActions,
}: {
  onOpenDocument: (id: string) => void;
  /** Opens the file menu a long press asks for. */
  onFileActions?: (doc: DocumentItem) => void;
}) {
  const theme = useTheme();
  const { t, n, language } = useI18n();
  const documents = activeDocuments(useLibrary((s) => s.documents));
  const toggleFavorite = useLibrary((s) => s.toggleFavorite);
  const favorites = favoriteDocuments(documents);

  return (
    <Screen>
      <View style={{ paddingHorizontal: theme.spacing.xxl, marginBottom: theme.spacing.xxl }}>
        <Text variant="largeTitle">{t('favorites.title')}</Text>
        <Text variant="footnote" color="secondary" style={{ marginTop: theme.spacing.xxs }}>
          {documentCountLabel(language, favorites.length, n)}
        </Text>
      </View>

      {favorites.length === 0 ? (
        <EmptyState icon="heart" title={t('favorites.empty.title')} body={t('favorites.empty.body')} />
      ) : (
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
          {favorites.map((doc, index) => (
            <View key={doc.id}>
              {index > 0 ? (
                <View style={{ height: 0.5, backgroundColor: theme.colors.separator, marginStart: theme.spacing.xxl + 52 }} />
              ) : null}
              <FileRow
                doc={doc}
                onPress={() => onOpenDocument(doc.id)}
                onLongPress={() => (onFileActions ? onFileActions(doc) : toggleFavorite(doc.id))}
                showChevron
              />
            </View>
          ))}
        </View>
      )}
    </Screen>
  );
}

export default FavoritesScreen;
