import React, { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { useI18n, useTheme } from '../design/ThemeProvider';
import { Sheet } from './Sheet';
import { Text } from './Text';
import { Icon, type IconName } from './Icon';
import { downloadDocument, deleteDocument } from '../services/fileActions';
import type { DocumentItem } from '../data/types';

/**
 * The menu a long press on a file opens.
 *
 * It holds the two actions a person expects on a file they own: take a copy to the phone, and
 * delete it. Delete is a move to the trash, not a wipe, and the sheet says so, so the press
 * never costs someone a document.
 */
export function FileActionsSheet({
  doc,
  onClose,
  onDeleted,
}: {
  doc: DocumentItem | null;
  onClose: () => void;
  onDeleted?: (doc: DocumentItem) => void;
}) {
  const theme = useTheme();
  const { t } = useI18n();
  const [busy, setBusy] = useState<'download' | 'delete' | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  if (!doc) return null;

  const run = async (kind: 'download' | 'delete') => {
    if (busy) return;
    setBusy(kind);
    setNotice(null);
    const result = kind === 'download' ? await downloadDocument(doc) : await deleteDocument(doc);
    setBusy(null);
    if (kind === 'delete') {
      if (result.ok) {
        onDeleted?.(doc);
        onClose();
      } else {
        setNotice({ ok: false, text: t('file.deleteFailed') });
      }
      return;
    }
    setNotice({ ok: result.ok, text: result.ok ? t('file.downloaded') : t('file.downloadFailed') });
  };

  const action = (icon: IconName, label: string, kind: 'download' | 'delete', tint?: string) => (
    <Pressable
      onPress={() => void run(kind)}
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={busy !== null}
      style={{
        flexDirection: theme.row,
        alignItems: 'center',
        paddingVertical: theme.spacing.lg,
        paddingHorizontal: theme.spacing.md,
        borderRadius: theme.radius.md,
        opacity: busy !== null && busy !== kind ? 0.5 : 1,
        backgroundColor: theme.colors.fill,
        marginTop: theme.spacing.sm,
      }}
    >
      <View style={{ width: 24, alignItems: 'center' }}>
        {busy === kind ? (
          <ActivityIndicator size="small" color={theme.colors.accent} />
        ) : (
          <Icon name={icon} size={19} color={tint ?? theme.colors.textPrimary} strokeWidth={2} />
        )}
      </View>
      <Text variant="callout" style={{ marginStart: theme.spacing.md, color: tint ?? theme.colors.textPrimary }}>
        {label}
      </Text>
    </Pressable>
  );

  return (
    <Sheet title={doc.name} onCancel={onClose} cancelLabel={t('common.cancel')}>
      {action('download', t('file.download'), 'download')}
      {action('trash', t('file.delete'), 'delete', theme.colors.error)}
      <Text variant="caption2" color="secondary" style={{ marginTop: theme.spacing.md }}>
        {t('file.deleteNote')}
      </Text>
      {notice ? (
        <Text variant="caption1" color={notice.ok ? 'secondary' : 'error'} style={{ marginTop: theme.spacing.sm }}>
          {notice.text}
        </Text>
      ) : null}
    </Sheet>
  );
}
