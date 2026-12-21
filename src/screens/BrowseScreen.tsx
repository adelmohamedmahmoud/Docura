import React, { useMemo } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { useI18n, useTheme } from '../design/ThemeProvider';
import { useInsets } from '../design/insets';
import { Screen } from '../components/Screen';
import { Text } from '../components/Text';
import { Icon } from '../components/Icon';
import { Button, IconButton } from '../components/Button';
import { SearchField } from '../components/SearchField';
import { FileRow, FileTile } from '../components/FileTile';
import { EmptyState } from '../components/EmptyState';
import { Glass } from '../components/Glass';
import { Sheet } from '../components/Sheet';
import { documentCountLabel } from '../i18n/plural';
import { useLibrary } from '../state/libraryStore';
import { activeDocuments } from '../services/trash';
import { FolderActionsSheet } from '../components/FolderActionsSheet';
import type { FolderItem } from '../data/types';
import { useSettings } from '../state/settingsStore';
import type { SortKey, DocumentItem } from '../data/types';
import { createFolderEverywhere } from '../services/libraryService';

export type BrowseScreenProps = {
  /** Opens the file menu a long press asks for. */
  onFileActions?: (doc: DocumentItem) => void;
  onOpenDocument: (id: string) => void;
};

const SORT_ORDER: SortKey[] = ['date', 'name', 'size', 'type'];

export function BrowseScreen({ onOpenDocument, onFileActions }: BrowseScreenProps) {
  const theme = useTheme();
  const { t, n } = useI18n();
  const insets = useInsets();
  const [width, setWidth] = React.useState(390);
  const language = useSettings((s) => s.language);
  const viewMode = useSettings((s) => s.viewMode);
  const setViewMode = useSettings((s) => s.setViewMode);

  const allDocuments = useLibrary((s) => s.documents);
  const documents = activeDocuments(allDocuments);
  const allFolders = useLibrary((s) => s.folders);
  // A deleted folder waits in the trash; it must not sit in the strip.
  const folders = allFolders.filter((folder) => !folder.deletedAt);
  const search = useLibrary((s) => s.search);
  const setSearch = useLibrary((s) => s.setSearch);
  const sortKey = useLibrary((s) => s.sortKey);
  const sortDirection = useLibrary((s) => s.sortDirection);
  const setSort = useLibrary((s) => s.setSort);
  const selectionMode = useLibrary((s) => s.selectionMode);
  const selectedIds = useLibrary((s) => s.selectedIds);
  const enterSelection = useLibrary((s) => s.enterSelection);
  const toggleSelected = useLibrary((s) => s.toggleSelected);
  const exitSelection = useLibrary((s) => s.exitSelection);
  const toggleFavorite = useLibrary((s) => s.toggleFavorite);
  const remove = useLibrary((s) => s.remove);
  const [activeFolder, setActiveFolder] = React.useState<string | null>(null);
  const [creatingFolder, setCreatingFolder] = React.useState(false);
  const [folderName, setFolderName] = React.useState('');
  const [folderMenu, setFolderMenu] = React.useState<FolderItem | null>(null);
  const visible = useLibrary((s) => s.visibleDocuments)(activeFolder);

  const columns = width >= 380 ? 3 : 2;
  const gridGap = theme.spacing.lg;
  const horizontal = theme.spacing.xxl;
  const tileWidth = Math.floor((width - horizontal * 2 - gridGap * (columns - 1)) / columns);

  const sortLabel = useMemo(() => {
    const key = `browse.sort.${sortKey}` as const;
    return t(key);
  }, [sortKey, t]);

  const selectedSet = new Set(selectedIds);
  const rows: typeof documents[] = [];
  for (let i = 0; i < visible.length; i += columns) rows.push(visible.slice(i, i + columns));

  return (
    <View
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      <View style={{ paddingTop: insets.top + 8 }}>
        <View style={{ paddingHorizontal: horizontal, flexDirection: theme.row, alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Text variant="largeTitle">{t('browse.title')}</Text>
            <Text variant="footnote" color="secondary" style={{ marginTop: theme.spacing.xxs }}>
              {documentCountLabel(language, documents.length, n)}
            </Text>
          </View>
          <View style={{ flexDirection: theme.row, alignItems: 'center', gap: theme.spacing.sm }}>
            <IconButton
              icon={viewMode === 'grid' ? 'list' : 'grid'}
              label={viewMode === 'grid' ? t('browse.view.list') : t('browse.view.grid')}
              onPress={() => setViewMode(viewMode === 'grid' ? 'list' : 'grid')}
            />
            <IconButton
              icon="sort"
              label={t('browse.sort')}
              onPress={() => {
                const next = SORT_ORDER[(SORT_ORDER.indexOf(sortKey) + 1) % SORT_ORDER.length] ?? 'date';
                setSort(next, next === 'name' ? 'asc' : 'desc');
              }}
              active={sortKey !== 'date'}
            />
          </View>
        </View>

        <View style={{ height: theme.spacing.xl }} />
        <SearchField value={search} placeholder={t('common.search')} onChangeText={setSearch} />

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: horizontal, gap: theme.spacing.sm, paddingTop: theme.spacing.xl }}
        >
          <FolderChip label={t('browse.root')} icon="folder" active={activeFolder === null} onPress={() => setActiveFolder(null)} />
          {folders.map((folder) => (
            <FolderChip
              key={folder.id}
              label={folder.name}
              icon="folder"
              active={activeFolder === folder.id}
              tint={folder.color ?? null}
              onPress={() => setActiveFolder(folder.id)}
              onLongPress={() => setFolderMenu(folder)}
            />
          ))}
          <FolderChip label={t('browse.newFolder')} icon="folderPlus" dashed onPress={() => { setFolderName(''); setCreatingFolder(true); }} />
        </ScrollView>
      </View>

      <View style={{ height: theme.spacing.md }} />

      {visible.length === 0 ? (
        <EmptyState
          icon="folder"
          title={t('browse.empty.title')}
          body={search ? t('common.search') : t('browse.empty.body')}
        />
      ) : viewMode === 'grid' ? (
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: horizontal,
            paddingTop: theme.spacing.lg,
            paddingBottom: theme.spacing.xxl + (selectionMode ? 42 : 0),
            gap: theme.spacing.xxl,
          }}
          showsVerticalScrollIndicator={false}
        >
          {rows.map((row, rowIndex) => (
            <View key={rowIndex} style={{ flexDirection: theme.row, gap: gridGap }}>
              {row.map((doc) => (
                <FileTile
                  key={doc.id}
                  doc={doc}
                  width={tileWidth}
                  selectionMode={selectionMode}
                  selected={selectedSet.has(doc.id)}
                  onPress={() => (selectionMode ? toggleSelected(doc.id) : onOpenDocument(doc.id))}
                  onLongPress={() => (onFileActions ? onFileActions(doc) : enterSelection(doc.id))}
                />
              ))}
            </View>
          ))}
        </ScrollView>
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingBottom: theme.spacing.xxl + (selectionMode ? 42 : 0) }}
          showsVerticalScrollIndicator={false}
        >
          <View
            style={{
              marginHorizontal: horizontal,
              borderRadius: theme.radius.card,
              backgroundColor: theme.colors.surfacePrimary,
              borderWidth: 1,
              borderColor: theme.colors.separator,
              overflow: 'hidden',
            }}
          >
            {visible.map((doc, index) => (
              <View key={doc.id}>
                {index > 0 ? <View style={{ height: 0.5, backgroundColor: theme.colors.separator, marginStart: horizontal + 52 }} /> : null}
                <FileRow
                  doc={doc}
                  selectionMode={selectionMode}
                  selected={selectedSet.has(doc.id)}
                  onPress={() => (selectionMode ? toggleSelected(doc.id) : onOpenDocument(doc.id))}
                  onLongPress={() => (onFileActions ? onFileActions(doc) : enterSelection(doc.id))}
                />
              </View>
            ))}
          </View>
        </ScrollView>
      )}

      {selectionMode ? (
        <Glass
          cornerRadius={theme.radius.xl}
          intensity="panel"
          style={{
            position: 'absolute',
            left: theme.spacing.xxl,
            right: theme.spacing.xxl,
            bottom: insets.bottom + 76,
            paddingVertical: theme.spacing.md,
            paddingHorizontal: theme.spacing.md,
          }}
        >
          <View style={{ flexDirection: theme.row, alignItems: 'center', justifyContent: 'space-between' }}>
            <SelectionAction icon="share" label={t('common.more')} />
            <SelectionAction icon="move" label={t('browse.sort')} />
            <SelectionAction
              icon="star"
              label={t('home.favorites')}
              onPress={() => {
                selectedIds.forEach((id) => toggleFavorite(id));
                exitSelection();
              }}
            />
            <SelectionAction
              icon="trash"
              label={t('common.cancel')}
              destructive
              onPress={() => {
                remove(selectedIds);
              }}
            />
          </View>
        </Glass>
      ) : null}

      {selectionMode ? (
        <View
          style={{
            position: 'absolute',
            top: insets.top + 8,
            left: 0,
            right: 0,
            alignItems: 'center',
            flexDirection: theme.row,
            justifyContent: 'center',
          }}
        >
          <Text variant="footnote" color="secondary">
            {`${n(selectedIds.length)} ${t('browse.selected')}`}
          </Text>
        </View>
      ) : null}

      <FolderActionsSheet folder={folderMenu} onClose={() => setFolderMenu(null)} />

      {creatingFolder ? (
        <Sheet
          title={t('folder.new.title')}
          onCancel={() => setCreatingFolder(false)}
          actions={
            <Button
              label={t('folder.new.create')}
              disabled={folderName.trim().length === 0}
              onPress={async () => {
                const name = folderName.trim();
                if (!name) return;
                setCreatingFolder(false);
                await createFolderEverywhere(name, null);
              }}
            />
          }
        >
          <TextInput
            value={folderName}
            onChangeText={setFolderName}
            placeholder={t('folder.new.placeholder')}
            placeholderTextColor={theme.colors.textSecondary}
            autoFocus
            returnKeyType="done"
            onSubmitEditing={async () => {
              const name = folderName.trim();
              if (!name) return;
              setCreatingFolder(false);
              await createFolderEverywhere(name, null);
            }}
            accessibilityLabel={t('folder.new.placeholder')}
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
        </Sheet>
      ) : null}
    </View>
  );
}

function FolderChip({
  label,
  icon,
  active,
  dashed,
  tint,
  onPress,
  onLongPress,
}: {
  label: string;
  icon: 'folder' | 'folderPlus';
  active?: boolean;
  dashed?: boolean;
  tint?: string | null;
  onPress?: () => void;
  onLongPress?: () => void;
}) {
  const theme = useTheme();
  const body = (
    <View
      style={{
        flexDirection: theme.row,
        alignItems: 'center',
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: theme.spacing.md,
        borderRadius: theme.radius.pill,
        backgroundColor: active ? theme.colors.accentSoft : theme.colors.surfacePrimary,
        borderWidth: 1,
        borderColor: active ? 'transparent' : theme.colors.separator,
        borderStyle: dashed ? 'dashed' : 'solid',
      }}
    >
      <Icon
        name={icon}
        size={14}
        color={tint ?? (active ? theme.colors.accent : theme.colors.textSecondary)}
        strokeWidth={1.9}
        filled={Boolean(tint)}
      />
      <Text variant="footnote" color={active ? 'accent' : 'primary'} style={{ marginStart: theme.spacing.sm, fontWeight: '500' }}>
        {label}
      </Text>
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={280}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      {body}
    </Pressable>
  );
}

function SelectionAction({ icon, label, onPress, destructive }: { icon: 'share' | 'move' | 'star' | 'trash'; label: string; onPress?: () => void; destructive?: boolean }) {
  const theme = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityLabel={label} style={{ alignItems: 'center', flex: 1, paddingVertical: theme.spacing.xs }}>
      <Icon name={icon} size={21} color={destructive ? theme.colors.error : theme.colors.accent} strokeWidth={1.8} />
      <Text variant="caption2" color={destructive ? 'error' : 'accent'} style={{ marginTop: 2 }} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

export default BrowseScreen;
