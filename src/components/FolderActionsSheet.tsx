import React, { useEffect, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { useI18n, useTheme } from '../design/ThemeProvider';
import { Sheet } from './Sheet';
import { Text } from './Text';
import { Icon } from './Icon';
import { renameFolderEverywhere, setFolderColorEverywhere, deleteFolderEverywhere } from '../services/libraryService';
import type { FolderItem } from '../data/types';

/**
 * The row of tints a folder can take.
 *
 * A curated set in the app's own palette, not a colour picker: a folder colour is a label, and
 * seven choices that already belong to the design read better than sixteen million that do not.
 */
export const FOLDER_TINTS = ['#FF3B30', '#FF9500', '#FFCC00', '#34C759', '#0A84FF', '#AF52DE', '#8E8E93'];

export function FolderActionsSheet({
  folder,
  onClose,
  onDeleted,
}: {
  folder: FolderItem | null;
  onClose: () => void;
  onDeleted?: () => void;
}) {
  const theme = useTheme();
  const { t } = useI18n();
  const [name, setName] = useState(folder?.name ?? '');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setName(folder?.name ?? '');
  }, [folder?.id, folder?.name]);

  if (!folder) return null;

  const commitName = async () => {
    const next = name.trim();
    if (!next || next === folder.name) return;
    setBusy(true);
    await renameFolderEverywhere(folder.id, next);
    setBusy(false);
  };

  return (
    <Sheet
      title={t('folder.actions.title')}
      subtitle={folder.name}
      onCancel={onClose}
      actions={
        <Pressable
          onPress={async () => {
            await commitName();
            onClose();
          }}
          disabled={busy || name.trim().length === 0}
          accessibilityLabel={t('folder.actions.rename')}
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
            {t('folder.actions.rename')}
          </Text>
        </Pressable>
      }
    >
      <TextInput
        value={name}
        onChangeText={setName}
        placeholder={t('folder.new.placeholder')}
        placeholderTextColor={theme.colors.textSecondary}
        accessibilityLabel={t('folder.actions.name')}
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

      <Text variant="caption1" color="secondary" style={{ marginTop: theme.spacing.lg }}>
        {t('folder.actions.color')}
      </Text>
      <View style={{ flexDirection: theme.row, flexWrap: 'wrap', gap: theme.spacing.md, marginTop: theme.spacing.sm }}>
        {FOLDER_TINTS.map((tint) => {
          const selected = (folder.color ?? null) === tint;
          return (
            <Pressable
              key={tint}
              onPress={() => void setFolderColorEverywhere(folder.id, tint)}
              accessibilityLabel={`${t('folder.actions.color')} ${tint}`}
              accessibilityState={{ selected }}
              style={{
                width: 32,
                height: 32,
                borderRadius: 16,
                backgroundColor: tint,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: selected ? 3 : 0,
                borderColor: theme.colors.textPrimary,
              }}
            >
              {selected ? <Icon name="check" size={14} color="#FFFFFF" strokeWidth={2.6} /> : null}
            </Pressable>
          );
        })}
        <Pressable
          onPress={() => void setFolderColorEverywhere(folder.id, null)}
          accessibilityLabel={t('folder.actions.colorDefault')}
          style={{
            height: 32,
            paddingHorizontal: theme.spacing.md,
            borderRadius: 16,
            alignItems: 'center',
            justifyContent: 'center',
            borderWidth: 1,
            borderColor: theme.colors.separator,
          }}
        >
          <Text variant="caption1" color="secondary">
            {t('folder.actions.colorDefault')}
          </Text>
        </Pressable>
      </View>

      <Pressable
        onPress={async () => {
          setBusy(true);
          await deleteFolderEverywhere(folder.id);
          setBusy(false);
          onDeleted?.();
          onClose();
        }}
        accessibilityLabel={t('folder.actions.delete')}
        style={{
          flexDirection: theme.row,
          alignItems: 'center',
          marginTop: theme.spacing.xl,
          paddingVertical: theme.spacing.md,
        }}
      >
        <Icon name="trash" size={18} color={theme.colors.error} strokeWidth={2} />
        <Text variant="callout" style={{ marginStart: theme.spacing.md, color: theme.colors.error }}>
          {t('folder.actions.delete')}
        </Text>
      </Pressable>
      <Text variant="caption2" color="secondary" style={{ marginTop: theme.spacing.xs }}>
        {t('folder.actions.deleteNote')}
      </Text>
    </Sheet>
  );
}
