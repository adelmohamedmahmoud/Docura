import 'react-native-gesture-handler';
import React, { useEffect } from 'react';
import { StatusBar } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { NavigationContainer, DarkTheme, DefaultTheme } from '@react-navigation/native';
import { ThemeProvider, useTheme } from './design/ThemeProvider';
import { InsetsProvider } from './design/insets';
import { RootNavigator } from './navigation/RootNavigator';
import { useSettings } from './state/settingsStore';
import { loadLibrary } from './services/libraryService';

/** Bridges the device safe area into the design system's insets context. */
function InsetsBridge({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return <InsetsProvider value={{ top: insets.top, bottom: insets.bottom }}>{children}</InsetsProvider>;
}

function Shell() {
  const theme = useTheme();
  const navigationTheme = {
    ...(theme.scheme === 'dark' ? DarkTheme : DefaultTheme),
    colors: {
      ...(theme.scheme === 'dark' ? DarkTheme : DefaultTheme).colors,
      background: theme.colors.background,
      card: theme.colors.surfacePrimary,
      text: theme.colors.textPrimary,
      border: theme.colors.separator,
      primary: theme.colors.accent,
    },
  };

  return (
    <NavigationContainer theme={navigationTheme}>
      <StatusBar barStyle={theme.scheme === 'dark' ? 'light-content' : 'dark-content'} />
      <RootNavigator />
    </NavigationContainer>
  );
}

export default function App() {
  const hydrate = useSettings((s) => s.hydrate);

  useEffect(() => {
    hydrate();
    loadLibrary().catch((error: unknown) => {
      // A failed index read must not crash the app; the library simply starts empty.
      console.warn('[docura] library load failed', error);
    });
  }, [hydrate]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <InsetsBridge>
          <ThemeProvider>
            <Shell />
          </ThemeProvider>
        </InsetsBridge>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
