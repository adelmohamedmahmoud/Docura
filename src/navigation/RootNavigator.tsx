import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { TabBar } from './TabBar';
import type { TabKey } from './types';
import { HomeScreen } from '../screens/HomeScreen';
import { BrowseScreen } from '../screens/BrowseScreen';
import { ToolsScreen } from '../screens/ToolsScreen';
import { FavoritesScreen } from '../screens/FavoritesScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { SearchScreen } from '../screens/SearchScreen';
import { useLibrary } from '../state/libraryStore';

export type RootStackParamList = {
  Tabs: undefined;
  Search: undefined;
};

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator<RootStackParamList>();

function Tabs() {
  const markOpened = useLibrary((s) => s.markOpened);

  /**
   * Opening a document is wired to the reader in phase 4. Until the native PDF
   * engine is registered, DOCURA records the open (so Recent stays truthful) and
   * does not pretend to render a page.
   */
  const openDocument = (id: string) => {
    markOpened(id);
  };

  return (
    <Tab.Navigator
      screenOptions={{ headerShown: false, animation: 'fade' }}
      tabBar={({ state, navigation }) => (
        <TabBar
          active={state.routes[state.index]?.name as TabKey}
          onSelect={(key) => navigation.navigate(key)}
          onSearch={() => navigation.navigate('Search')}
        />
      )}
    >
      <Tab.Screen name="home">{({ navigation }) => <HomeScreen onOpenSearch={() => navigation.navigate('Search')} onOpenDocument={openDocument} onNavigate={(tab) => navigation.navigate(tab)} />}</Tab.Screen>
      <Tab.Screen name="browse">{() => <BrowseScreen onOpenDocument={openDocument} />}</Tab.Screen>
      <Tab.Screen name="tools" component={ToolsScreen} />
      <Tab.Screen name="favorites">{() => <FavoritesScreen onOpenDocument={openDocument} />}</Tab.Screen>
      <Tab.Screen name="settings" component={SettingsScreen} />
    </Tab.Navigator>
  );
}

export function RootNavigator() {
  const markOpened = useLibrary((s) => s.markOpened);
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Tabs" component={Tabs} />
      <Stack.Screen name="Search" options={{ presentation: 'modal' }}>
        {({ navigation }) => <SearchScreen onClose={() => navigation.goBack()} onOpenDocument={markOpened} />}
      </Stack.Screen>
    </Stack.Navigator>
  );
}
