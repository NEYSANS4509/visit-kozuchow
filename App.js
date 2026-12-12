// App.js
// Główny komponent nawigacyjny aplikacji Visit Kożuchów.
import React, { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import Ionicons from '@expo/vector-icons/Ionicons';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  NavigationContainer,
  getStateFromPath as defaultGetStateFromPath,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

// Kontekst językowy (i18n), dostępności cyfrowej (WCAG 2.1 AA) oraz ulubionych miejsc
import { LanguageProvider } from './src/context/LanguageContext';
import { AccessibilityProvider, useAccessibility } from './src/context/AccessibilityContext';
import { FavoritesProvider } from './src/context/FavoritesContext';
import { placesService } from './src/services/placesService';
import ErrorBoundary from './src/components/ErrorBoundary';

// Import ekranów aplikacji
import WelcomeScreen from './src/screens/WelcomeScreen';
import ExploreScreen from './src/screens/ExploreScreen';
import MapScreen from './src/screens/MapScreen';
import QRScannerScreen from './src/screens/QRScannerScreen';
import CastleDetailScreen from './src/screens/CastleDetailScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import AIChatScreen from './src/screens/AIChatScreen';

SplashScreen.preventAutoHideAsync().catch(() => {});

const Stack = createNativeStackNavigator();

/**
 * Konfiguracja Deep Linking (visitkozuchow://) pozwalająca systemowej kamerze telefonu
 * otwierać bezpośrednio kartę zabytku z tabliczki QR (np. visitkozuchow://place/place_01).
 *
 * Linki https:// celowo nie są obsługiwane: domena visit-kozuchow.pl nie istnieje, a bez
 * plików assetlinks.json / apple-app-site-association system i tak otworzyłby przeglądarkę.
 */
const linking = {
  prefixes: ['visitkozuchow://'],
  config: {
    screens: {
      Welcome: 'welcome',
      Explore: 'explore',
      Map: 'map',
      QRScanner: 'qr',
      CastleDetail: 'place/:placeId',
      Settings: 'settings',
      AIChat: 'chat',
    },
  },
  getStateFromPath(path, options) {
    const foundPlace = placesService.resolvePlaceFromStringSync(path);
    if (foundPlace) {
      return {
        routes: [
          { name: 'Explore' },
          {
            name: 'CastleDetail',
            params: {
              placeId: foundPlace.id,
              placeData: foundPlace,
            },
          },
        ],
      };
    }
    return defaultGetStateFromPath(path, options);
  },
};

/**
 * Wewnętrzny nawigator reagujący na dynamiczną zmianę motywu, kontrastu oraz redukcji ruchu.
 */
function AppNavigator() {
  const { isDarkMode, colors, reduceMotion } = useAccessibility();

  return (
    <>
      <StatusBar
        style={isDarkMode ? 'light' : 'dark'}
        backgroundColor={colors.backgroundLight}
      />
      <NavigationContainer linking={linking}>
        <Stack.Navigator
          initialRouteName="Welcome"
          screenOptions={{
            headerShown: false,
            animation: reduceMotion ? 'none' : 'slide_from_right',
            contentStyle: { backgroundColor: colors.backgroundLight },
          }}
        >
          {/* Ekran powitalny */}
          <Stack.Screen
            name="Welcome"
            component={WelcomeScreen}
            options={{ animation: reduceMotion ? 'none' : 'fade' }}
          />

          {/* Główny katalog zabytków i rekomendacji */}
          <Stack.Screen
            name="Explore"
            component={ExploreScreen}
            options={{ animation: reduceMotion ? 'none' : 'fade' }}
          />

          {/* Interaktywna mapa miasta z lokalizacją GPS */}
          <Stack.Screen
            name="Map"
            component={MapScreen}
          />

          {/* Skaner kodów QR przy zabytkach */}
          <Stack.Screen
            name="QRScanner"
            component={QRScannerScreen}
            options={{ animation: reduceMotion ? 'none' : 'fade_from_bottom' }}
          />

          {/* Uniwersalna karta szczegółów zabytku lub sali */}
          <Stack.Screen
            name="CastleDetail"
            component={CastleDetailScreen}
          />

          {/* Ekran ustawień, motywu i ułatwień dostępu (WCAG 2.1 AA) */}
          <Stack.Screen
            name="Settings"
            component={SettingsScreen}
          />

          {/* Asystent i inteligentny przewodnik turystyczny AI */}
          <Stack.Screen
            name="AIChat"
            component={AIChatScreen}
            options={{
              animation: reduceMotion ? 'none' : 'slide_from_bottom',
            }}
          />
        </Stack.Navigator>
      </NavigationContainer>
    </>
  );
}

/**
 * Główny komponent aplikacji ładujący czcionkę ikon Ionicons i konfigurujący dostawców kontekstu.
 */
export default function App() {
  const [fontsLoaded, fontError] = useFonts(Ionicons.font);

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <LanguageProvider>
        <AccessibilityProvider>
          <FavoritesProvider>
            <ErrorBoundary>
              <AppNavigator />
            </ErrorBoundary>
          </FavoritesProvider>
        </AccessibilityProvider>
      </LanguageProvider>
    </SafeAreaProvider>
  );
}
