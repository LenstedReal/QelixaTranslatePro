import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useCallback, useEffect, useState, type ComponentType } from 'react';
import { BackHandler, KeyboardAvoidingView, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BottomNav } from './src/components/chrome';
import { Drawer } from './src/components/Drawer';
import { UIProvider, useUI } from './src/components/overlays';
import { RouterProvider, TAB_ROOTS, useRouter, type RouteName } from './src/navigation/router';
import { GlossaryScreen } from './src/screens/GlossaryScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { AboutScreen, OfflineScreen, PrivacyScreen, TermsScreen } from './src/screens/InfoScreens';
import { IntroSplash } from './src/screens/IntroSplash';
import { HistoryScreen, SavedScreen } from './src/screens/ListScreens';
import { EngineScreen, SettingsScreen } from './src/screens/SettingsScreens';
import { ConversationScreen } from './src/screens/ConversationScreen';
import { BatchScreen, DocumentScreen, ToolsScreen } from './src/screens/ToolsScreens';
import { UrlScreen } from './src/screens/UrlScreen';
import { AppStateProvider, useApp } from './src/state/AppState';
import { ThemeProvider, useTheme } from './src/theme/theme';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

const SCREENS: Record<RouteName, ComponentType> = {
  home: HomeScreen,
  tools: ToolsScreen,
  settings: SettingsScreen,
  history: HistoryScreen,
  saved: SavedScreen,
  offline: OfflineScreen,
  glossary: GlossaryScreen,
  about: AboutScreen,
  privacy: PrivacyScreen,
  terms: TermsScreen,
  engine: EngineScreen,
  batch: BatchScreen,
  document: DocumentScreen,
  conversation: ConversationScreen,
  url: UrlScreen,
};

export default function App() {
  return (
    <SafeAreaProvider>
      <AppStateProvider>
        <Themed />
      </AppStateProvider>
    </SafeAreaProvider>
  );
}

/** Ground colour shared by the native splash, the opening screen and the dark theme. */
const GROUND = '#05070A';

function Themed() {
  const { ready, settings } = useApp();
  if (!ready) return <View style={{ flex: 1, backgroundColor: GROUND }} />;
  return (
    <ThemeProvider mode={settings.theme} accent={settings.accent} fontScale={settings.fontScale}>
      <RouterProvider>
        {/*
          Android is edge-to-edge: the window no longer resizes for the keyboard, so the whole app
          (screens, sheets, dialogs) gets a bottom padding equal to the keyboard height here — once,
          for every screen. Screens must NOT add their own KeyboardAvoidingView.
        */}
        <KeyboardAvoidingView style={styles.root} behavior="padding">
          <UIProvider drawer={(open, close) => <Drawer open={open} onClose={close} />}>
            <Root />
          </UIProvider>
        </KeyboardAvoidingView>
      </RouterProvider>
    </ThemeProvider>
  );
}

function Root() {
  const t = useTheme();
  const { serverChecked } = useApp();
  const [intro, setIntro] = useState(true);
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(t.c.bg).catch(() => undefined);
  }, [t.c.bg]);
  const hideNative = useCallback(() => {
    SplashScreen.hideAsync().catch(() => undefined);
  }, []);
  return (
    <View style={[styles.root, { backgroundColor: t.c.bg }]}>
      <StatusBar style={t.dark || intro ? 'light' : 'dark'} />
      <Navigator />
      {intro ? <IntroSplash ready={serverChecked} onReady={hideNative} onDone={() => setIntro(false)} /> : null}
    </View>
  );
}

function Navigator() {
  const { stack, back } = useRouter();
  const ui = useUI();
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => ui.closeTop() || back());
    return () => sub.remove();
  }, [ui, back]);
  const top = stack[stack.length - 1];
  const showNav = !!top && TAB_ROOTS.includes(top.name);
  return (
    <View style={styles.root}>
      {stack.map((route, i) => {
        const Screen = SCREENS[route.name];
        const visible = i === stack.length - 1;
        return (
          <View key={route.key} style={[StyleSheet.absoluteFill, { display: visible ? 'flex' : 'none' }]} accessibilityElementsHidden={!visible} importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}>
            <Screen />
          </View>
        );
      })}
      {showNav ? <BottomNav /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
