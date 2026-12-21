import React, { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useI18n, useTheme } from '../design/ThemeProvider';
import { useInsets } from '../design/insets';
import { Text } from '../components/Text';
import { Icon } from '../components/Icon';
import { FileRow } from '../components/FileTile';
import { EmptyState } from '../components/EmptyState';
import { Sheet } from '../components/Sheet';
import { useLibrary } from '../state/libraryStore';
import { restoreDocument, emptyTrash } from '../services/fileActions';
import { restoreFolderEverywhere } from '../services/libraryService';
import { countLabel } from '../i18n/plural';
import type { DocumentItem } from '../data/types';

/**
 * The trash.
 *
 * A delete in DOCURA moves the file here instead of removing it, so a wrong press costs
 * nothing: every row can come back, and the whole bin can be emptied when the user means it.
 * The files themselves stay where they were; emptying the trash forgets them, it does not
 * delete anything from the device.
 */
export function TrashScreen({ onClose }: { onClose: () => void }) {
  const theme = useTheme();
  const { t, n, language } = useI18n();
  const insets = useInsets();
  const documents = useLibrary((s) => s.documents);
  const folders = useLibrary((s) => s.folders);
  const trashed = documents
    .filter((doc) => Boolean(doc.deletedAt))
    .sort((a, b) => String(b.deletedAt).localeCompare(String(a.deletedAt)));
  const trashedFolders = folders
    .filter((folder) => Boolean(folder.deletedAt))
    .sort((a, b) => String(b.deletedAt).localeCompare(String(a.deletedAt)));
  const empty = trashed.length === 0 && trashedFolders.length === 0;
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const restore = async (doc: DocumentItem) => {
    if (busy) return;
    setBusy(true);
    await restoreDocument(doc);
    setBusy(false);
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background, paddingTop: insets.top + 8 }}>
      <View style={{ flexDirection: theme.row, alignItems: 'center', paddingHorizontal: theme.spacing.xxl }}>
        <Pressable onPress={onClose} accessibilityLabel={t('common.close')} style={{ padding: theme.spacing.sm }}>
          <Icon name={theme.isRTL ? 'chevronRight' : 'chevronLeft'} size={22} color={theme.colors.accent} strokeWidth={2.2} />
        </Pressable>
        <Text variant="title2" style={{ flex: 1, marginStart: theme.spacing.sm }}>
          {t('trash.title')}
        </Text>
        {!empty ? (
          <Pressable onPress={() => setConfirming(true)} accessibilityLabel={t('trash.empty')} style={{ padding: theme.spacing.sm }}>
            <Text variant="callout" style={{ color: theme.colors.error }}>
              {t('trash.empty')}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {empty ? (
        <EmptyState icon="trash" title={t('trash.emptyTitle')} body={t('trash.emptyBody')} />
      ) : (
        <ScrollView contentContainerStyle={{ paddingTop: theme.spacing.lg, paddingBottom: insets.bottom + 40 }}>
          <Text variant="footnote" color="secondary" style={{ paddingHorizontal: theme.spacing.xxl, marginBottom: theme.spacing.sm }}>
            {countLabel(language, trashed.length + trashedFolders.length, n)}
          </Text>
          {trashedFolders.map((folder) => (
            <View
              key={folder.id}
              style={{
                flexDirection: theme.row,
                alignItems: 'center',
                marginHorizontal: theme.spacing.xxl,
                marginBottom: theme.spacing.sm,
                padding: theme.spacing.lg,
                borderRadius: theme.radius.card,
                backgroundColor: theme.colors.surfacePrimary,
                borderWidth: 1,
                borderColor: theme.colors.separator,
              }}
            >
              <Icon name="folder" size={18} color={folder.color ?? theme.colors.textSecondary} strokeWidth={2} filled />
              <Text variant="callout" numberOfLines={1} style={{ flex: 1, marginStart: theme.spacing.md }}>
                {folder.name}
              </Text>
              <Pressable
                onPress={async () => {
                  await restoreFolderEverywhere(folder.id);
                }}
                accessibilityLabel={`${t('trash.restore')} ${folder.name}`}
                style={{ paddingHorizontal: theme.spacing.md }}
              >
                <Text variant="callout" style={{ color: theme.colors.accent }}>
                  {t('trash.restore')}
                </Text>
              </Pressable>
            </View>
          ))}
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
            {trashed.map((doc, index) => (
              <View key={doc.id}>
                {index > 0 ? (
                  <View style={{ height: 0.5, backgroundColor: theme.colors.separator, marginStart: theme.spacing.xxl + 52 }} />
                ) : null}
                <View style={{ flexDirection: theme.row, alignItems: 'center' }}>
                  <View style={{ flex: 1 }}>
                    <FileRow doc={doc} onPress={() => undefined} />
                  </View>
                  <Pressable
                    onPress={() => void restore(doc)}
                    accessibilityLabel={`${t('trash.restore')} ${doc.name}`}
                    style={{ paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.md }}
                  >
                    <Text variant="callout" style={{ color: theme.colors.accent }}>
                      {t('trash.restore')}
                    </Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        </ScrollView>
      )}

      {confirming ? (
        <Sheet
          title={t('trash.emptyTitle')}
          onCancel={() => setConfirming(false)}
          actions={
            <Pressable
              onPress={async () => {
                setBusy(true);
                await emptyTrash();
                setBusy(false);
                setConfirming(false);
              }}
              accessibilityLabel={t('trash.emptyConfirm')}
              style={{
                minHeight: theme.control.md,
                justifyContent: 'center',
                paddingVertical: theme.spacing.sm,
                paddingHorizontal: theme.spacing.xl,
                borderRadius: theme.radius.pill,
                backgroundColor: theme.colors.error,
              }}
            >
              <Text variant="callout" style={{ color: '#FFFFFF', fontWeight: '600' }}>
                {t('trash.emptyConfirm')}
              </Text>
            </Pressable>
          }
        >
          <Text variant="callout" color="secondary">
            {t('trash.emptyBody')}
          </Text>
        </Sheet>
      ) : null}
    </View>
  );
}

export default TrashScreen;
