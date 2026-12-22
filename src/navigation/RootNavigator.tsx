import React, { useEffect, useState } from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator, type NativeStackScreenProps } from '@react-navigation/native-stack';
import { Pressable, View } from 'react-native';
import { TabBar } from './TabBar';
import type { TabKey } from './types';
import { HomeScreen } from '../screens/HomeScreen';
import { BrowseScreen } from '../screens/BrowseScreen';
import { ToolsScreen } from '../screens/ToolsScreen';
import { FavoritesScreen } from '../screens/FavoritesScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { SearchScreen } from '../screens/SearchScreen';
import { PdfReaderScreen } from '../screens/PdfReaderScreen';
import { OfficeScreen } from '../screens/OfficeScreen';
import { useLibrary } from '../state/libraryStore';
import { useI18n, useTheme } from '../design/ThemeProvider';
import { useInsets } from '../design/insets';
import { Text } from '../components/Text';
import { Icon } from '../components/Icon';
import { openPdf } from '../services/pdfEngine';
import type { PdfPageSource } from '../services/pdfEngine';
import { rememberPage, importPickedFiles } from '../services/libraryService';
import { pickDocuments } from '../services/filePicker';
import { FileActionsSheet } from '../components/FileActionsSheet';
import { TrashScreen } from '../screens/TrashScreen';
import type { DocumentItem } from '../data/types';

export type RootStackParamList = {
  Tabs: undefined;
  Search: undefined;
  Trash: undefined;
  /** The reader. A document id, not a page source: the screen opens the file itself. */
  Reader: { documentId: string };
};

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator<RootStackParamList>();

type TabsProps = NativeStackScreenProps<RootStackParamList, 'Tabs'>;

function Tabs({ navigation }: TabsProps) {
  const markOpened = useLibrary((s) => s.markOpened);
  const [actionsFor, setActionsFor] = useState<DocumentItem | null>(null);

  /**
   * The add button in the tab bar imports a document, wherever the user is.
   *
   * Import used to live only on the home screen, so adding a file from Browse or Tools meant
   * going home first. A failure here has nowhere to show a sheet, so it is logged and the
   * library simply does not change.
   */
  const addDocument = async () => {
    try {
      const files = await pickDocuments();
      if (files.length > 0) await importPickedFiles(files);
    } catch (error) {
      console.error('[docura] import from the tab bar failed', error);
    }
  };

  /**
   * Opening a document now opens the reader.
   *
   * It used to record the open and nothing else: the reader screen was built, complete with
   * annotations, download and share, and no route pointed at it. Tapping a document, the first
   * thing anyone tries in a document app, answered with nothing.
   */
  const openDocument = (id: string) => {
    markOpened(id);
    navigation.navigate('Reader', { documentId: id });
  };

  return (
    <View style={{ flex: 1 }}>
      <Tab.Navigator
      screenOptions={{ headerShown: false, animation: 'fade' }}
      tabBar={({ state, navigation: tabNavigation }) => (
        <TabBar
          active={state.routes[state.index]?.name as TabKey}
          onSelect={(key) => (tabNavigation as { navigate: (name: string) => void }).navigate(key)}
          onAdd={() => void addDocument()}
        />
      )}
    >
      <Tab.Screen name="home">
        {({ navigation: tabNavigation }) => (
          <HomeScreen
            onOpenSearch={() => navigation.navigate('Search')}
            onOpenDocument={openDocument}
            onNavigate={(tab) => tabNavigation.navigate(tab)}
            onFileActions={setActionsFor}
          />
        )}
      </Tab.Screen>
      <Tab.Screen name="browse">
        {() => <BrowseScreen onOpenDocument={openDocument} onFileActions={setActionsFor} />}
      </Tab.Screen>
      <Tab.Screen name="tools" component={ToolsScreen} />
      <Tab.Screen name="favorites">
        {() => <FavoritesScreen onOpenDocument={openDocument} onFileActions={setActionsFor} />}
      </Tab.Screen>
      <Tab.Screen name="settings">
        {() => <SettingsScreen onOpenTrash={() => navigation.navigate('Trash')} />}
      </Tab.Screen>
      </Tab.Navigator>
      <FileActionsSheet doc={actionsFor} onClose={() => setActionsFor(null)} />
    </View>
  );
}

/**
 * Opens the document's file and hands the page source to the reader.
 *
 * Every failure is stated on screen with a way back, because a blank reader would look like
 * the same nothing the reader was mounted to fix.
 */
function ReaderRoute({ documentId, onClose }: { documentId: string; onClose: () => void }) {
  const theme = useTheme();
  const { t } = useI18n();
  const insets = useInsets();
  const document = useLibrary((s) => s.documents.find((item) => item.id === documentId));
  const [source, setSource] = useState<PdfPageSource | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    if (!document) {
      setFailure(t('reader.missing'));
      return () => {
        live = false;
      };
    }
    // Word, PowerPoint and Excel go to the Office reader, so the PDF engine is not asked for them.
    if (document.kind === 'docx' || document.kind === 'pptx' || document.kind === 'xlsx') {
      return () => {
        live = false;
      };
    }
    openPdf(document.uri, document.name)
      .then((opened: PdfPageSource | null) => {
        if (!live) return;
        if (!opened) setFailure(t('reader.noEngine'));
        else setSource(opened);
      })
      .catch((error: unknown) => {
        if (!live) return;
        console.error('[docura] opening the document failed', error);
        setFailure(error instanceof Error && error.message ? error.message : t('reader.failed'));
      });
    return () => {
      live = false;
    };
    // t is stable enough here; the document identity is what the open depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId, document?.uri]);

  // Word, PowerPoint and Excel are read by the native Office module, not by the PDF engine.
  if (document && (document.kind === 'docx' || document.kind === 'pptx' || document.kind === 'xlsx')) {
    return (
      <OfficeScreen
        document={document}
        initialPage={document.lastPage ?? 0}
        onClose={onClose}
        onPageChange={(page) => {
          void rememberPage(documentId, page).catch(() => undefined);
        }}
      />
    );
  }

  if (source) {
    return (
      <PdfReaderScreen
        source={source}
        initialPage={document?.lastPage ?? 0}
        onClose={onClose}
        onPageChange={(page) => {
          void rememberPage(documentId, page).catch(() => undefined);
        }}
      />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background, paddingTop: insets.top + 8 }}>
      <Pressable
        onPress={onClose}
        accessibilityLabel={t('common.close')}
        style={{ padding: theme.spacing.lg, alignSelf: theme.isRTL ? 'flex-end' : 'flex-start' }}
      >
        <Icon name={theme.isRTL ? 'chevronRight' : 'chevronLeft'} size={22} color={theme.colors.accent} strokeWidth={2.2} />
      </Pressable>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: theme.spacing.xxl }}>
        <Text variant="headline" style={{ textAlign: 'center' }}>
          {failure ?? t('reader.opening')}
        </Text>
      </View>
    </View>
  );
}

export function RootNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Tabs" component={Tabs} />
      <Stack.Screen name="Search" options={{ presentation: 'modal' }}>
        {({ navigation }) => (
          <SearchScreen
            onClose={() => navigation.goBack()}
            onOpenDocument={(id) => {
              useLibrary.getState().markOpened(id);
              navigation.replace('Reader', { documentId: id });
            }}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="Trash" options={{ presentation: 'modal' }}>
        {({ navigation }) => <TrashScreen onClose={() => navigation.goBack()} />}
      </Stack.Screen>
      <Stack.Screen name="Reader" options={{ animation: 'slide_from_right' }}>
        {({ navigation, route }) => (
          <ReaderRoute documentId={route.params.documentId} onClose={() => navigation.goBack()} />
        )}
      </Stack.Screen>
    </Stack.Navigator>
  );
}
