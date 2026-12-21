import { Doto_800ExtraBold } from '@expo-google-fonts/doto';
import {
  Geist_300Light,
  Geist_400Regular,
  Geist_500Medium,
  Geist_600SemiBold,
  Geist_700Bold,
  useFonts,
} from '@expo-google-fonts/geist';
import { GeistMono_400Regular, GeistMono_500Medium } from '@expo-google-fonts/geist-mono';
import { InstrumentSerif_400Regular, InstrumentSerif_400Regular_Italic } from '@expo-google-fonts/instrument-serif';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useCallback, useEffect, useState } from 'react';
import { View, useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { IntroSplash } from '../components/IntroSplash';
import { startListingSync } from '../lib/listingSync';
import { useHydrated, useStore } from '../lib/store';
import { applyScheme, colors } from '../lib/theme';

// Web (navegador del teléfono): sin contorno del sistema en los campos y sin rebote ni zoom accidental.
if (typeof document !== 'undefined') {
  const st = document.createElement('style');
  st.textContent =
    'input,textarea{outline:none!important}html,body{overscroll-behavior:none;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none}input,textarea{-webkit-user-select:text;user-select:text}';
  document.head.appendChild(st);
}

// El splash nativo queda hasta que la intro (una copia exacta) está dibujada; ella lo suelta.
SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [intro, setIntro] = useState(true);
  const endIntro = useCallback(() => setIntro(false), []);
  const [loaded] = useFonts({
    Geist_300Light,
    Geist_400Regular,
    Geist_500Medium,
    Geist_600SemiBold,
    Geist_700Bold,
    GeistMono_400Regular,
    GeistMono_500Medium,
    InstrumentSerif_400Regular,
    InstrumentSerif_400Regular_Italic,
    Doto_800ExtraBold,
  });

  const hydrated = useHydrated();
  const pref = useStore((s) => s.themePref);
  const system = useColorScheme();
  const scheme = pref === 'system' ? (system === 'light' ? 'light' : 'dark') : pref;
  // Se aplica antes de dibujar: los estilos (themed) leen el esquema al renderizar.
  applyScheme(scheme);

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(colors.bg);
  }, [scheme]);

  // Con la tienda cargada, las publicaciones propias se suben al servidor (de ahí sale el precio al cobrar).
  useEffect(() => {
    if (hydrated) startListingSync();
  }, [hydrated]);

  if (!loaded || !hydrated) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;

  const base = scheme === 'light' ? DefaultTheme : DarkTheme;
  const theme = {
    ...base,
    colors: { ...base.colors, background: colors.bg, card: colors.bg, primary: colors.accent, text: colors.text, border: colors.line },
  };

  return (
    // key: al cambiar de modo se vuelve a montar todo con la paleta nueva
    <GestureHandlerRootView key={scheme} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ThemeProvider value={theme}>
        <StatusBar style={scheme === 'light' ? 'dark' : 'light'} />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, statusBarStyle: scheme === 'light' ? 'dark' : 'light' }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="listing/[id]" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="publish" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
          <Stack.Screen name="sell" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
          <Stack.Screen name="user/[id]" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="profile-edit" options={{ presentation: 'modal' }} />
          <Stack.Screen name="offer/[id]" options={{ presentation: 'modal' }} />
          <Stack.Screen name="checkout/[id]" options={{ presentation: 'modal' }} />
          <Stack.Screen name="chat/[id]" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="scan" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
          <Stack.Screen name="login" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
          <Stack.Screen name="legal" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="credits" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="match/[id]" options={{ presentation: 'fullScreenModal', animation: 'fade', gestureEnabled: false }} />
          <Stack.Screen name="welcome" options={{ animation: 'fade', gestureEnabled: false }} />
          <Stack.Screen name="payout" options={{ animation: 'slide_from_right' }} />
        </Stack>
      </ThemeProvider>
      {intro && <IntroSplash onDone={endIntro} />}
    </GestureHandlerRootView>
  );
}
