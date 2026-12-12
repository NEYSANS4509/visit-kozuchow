// src/context/AccessibilityContext.js
import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import { AccessibilityInfo, useColorScheme } from 'react-native';
import { colors as defaultColors, darkColors } from '../theme/colors';
import {
  STORAGE_KEYS,
  DEFAULT_A11Y_PREFERENCES,
  getThemeModeSync,
  saveThemeMode,
  getA11yPreferencesSync,
  saveA11yPreferences,
  normalizeA11yPreferences,
  isValidThemeMode,
  isValidTtsRate,
  migrateLegacyKeyIfNeeded,
} from '../services/storageService';

const DEFAULT_A11Y_STATE = DEFAULT_A11Y_PREFERENCES;

/**
 * Kontekst dostępności cyfrowej (WCAG 2.1 AA) oraz personalizacji motywu dla całej aplikacji Visit Kożuchów.
 */
const AccessibilityContext = createContext(null);

/**
 * Paleta kolorów o podwyższonym kontraście dla trybu jasnego (WCAG AAA - kontrast tekstu >= 7:1 na jasnym tle).
 */
const HIGH_CONTRAST_COLORS = {
  ...defaultColors,
  primary: '#004B87',
  onPrimary: '#FFFFFF',
  primaryLight: '#DCEBFA',
  primaryAccessible: '#002E54',
  white: '#FFFFFF',
  textPrimary: '#000000',
  textSecondary: '#111827',
  textDark: '#000000',
  textMuted: '#1F2937',
  borderLight: '#000000',
  borderMuted: '#374151',
  surfaceMuted: '#CBD5E1',
  backgroundLight: '#FFFFFF',
  danger: '#991B1B',
  dangerSoft: '#FEE2E2',
  dangerText: '#7F1D1D',
  highContrastBorder: '#000000',
};

/**
 * Paleta kolorów o podwyższonym kontraście dla trybu ciemnego (WCAG AAA).
 */
const DARK_HIGH_CONTRAST_COLORS = {
  ...darkColors,
  primary: '#67E8F9',
  onPrimary: '#000000',
  primaryLight: '#164E63',
  primaryAccessible: '#67E8F9',
  white: '#1E1E1E',
  textPrimary: '#FFFFFF',
  textSecondary: '#F1F5F9',
  textDark: '#FFFFFF',
  textMuted: '#E2E8F0',
  borderLight: '#FFFFFF',
  borderMuted: '#4A4A4A',
  surfaceMuted: '#242424',
  backgroundLight: '#000000',
  danger: '#FCA5A5',
  dangerSoft: '#7F1D1D',
  dangerText: '#FEF2F2',
  aiAccent: '#67E8F9',
  highContrastBorder: '#FFFFFF',
};

/**
 * Paleta bezpieczna dla osób z zaburzeniami rozpoznawania barw w trybie jasnym.
 */
const COLOR_BLIND_COLORS = {
  ...defaultColors,
  primary: '#0D6EFD',
  onPrimary: '#FFFFFF',
  primaryAccessible: '#0A58CA',
  success: '#0284C7',
  warning: '#D97706',
  danger: '#C026D3',
  dangerSoft: '#FAE8FF',
  dangerText: '#86198F',
  aiAccent: '#0D6EFD',
};

/**
 * Paleta bezpieczna dla osób z zaburzeniami rozpoznawania barw w trybie ciemnym.
 */
const DARK_COLOR_BLIND_COLORS = {
  ...darkColors,
  primary: '#38BDF8',
  onPrimary: '#0E0F14',
  primaryAccessible: '#38BDF8',
  success: '#38BDF8',
  warning: '#FBBF24',
  danger: '#E879F9',
  dangerSoft: '#4A044E',
  dangerText: '#F0ABFC',
  aiAccent: '#38BDF8',
};

const persistA11y = (updated) => {
  saveA11yPreferences(updated);
};

/**
 * Dostawca kontekstu dostępności (AccessibilityProvider).
 * Wczytuje zapisany motyw i flagi dostępności synchronicznie w 0 ms z natywnej bazy SQLite,
 * eliminując migotanie motywu przy starcie aplikacji oraz zachowując pełną migrację z AsyncStorage.
 */
export function AccessibilityProvider({ children }) {
  const systemColorScheme = useColorScheme();
  const [themeMode, setThemeModeState] = useState(() => getThemeModeSync() || 'system'); // 'system' | 'light' | 'dark'
  const [a11y, setA11y] = useState(() => getA11yPreferencesSync() || DEFAULT_A11Y_STATE);

  // Jednorazowa migracja ze starszego AsyncStorage oraz nasłuchiwanie systemowej opcji Reduce Motion
  useEffect(() => {
    let isMounted = true;

    (async () => {
      try {
        const osReduceMotion = await AccessibilityInfo.isReduceMotionEnabled().catch(() => false);
        if (!isMounted) return;

        if (getThemeModeSync() === null) {
          await migrateLegacyKeyIfNeeded(STORAGE_KEYS.THEME, (savedTheme) => {
            if (isMounted && isValidThemeMode(savedTheme)) {
              setThemeModeState(savedTheme);
            }
          });
        }

        const existingA11y = getA11yPreferencesSync();
        if (existingA11y === null) {
          const migrated = await migrateLegacyKeyIfNeeded(STORAGE_KEYS.A11Y, (rawA11y) => {
            if (!isMounted) return;
            try {
              const parsed = JSON.parse(rawA11y);
              const normalized = normalizeA11yPreferences({
                ...parsed,
                reduceMotion:
                  typeof parsed?.reduceMotion === 'boolean'
                    ? parsed.reduceMotion
                    : Boolean(osReduceMotion),
              });
              setA11y(normalized);
              saveA11yPreferences(normalized);
            } catch (_e) {}
          });

          if (!migrated && isMounted && osReduceMotion) {
            setA11y((prev) => {
              const next = { ...prev, reduceMotion: true };
              saveA11yPreferences(next);
              return next;
            });
          }
        }
      } catch (_e) {
        // Cicha obsługa błędów odczytu pamięci
      }
    })();

    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      if (isMounted) {
        setA11y((prev) => {
          const next = { ...prev, reduceMotion: Boolean(enabled) };
          persistA11y(next);
          return next;
        });
      }
    });

    return () => {
      isMounted = false;
      subscription?.remove?.();
    };
  }, []);

  const isDarkMode = useMemo(() => {
    if (themeMode === 'system') {
      return systemColorScheme === 'dark';
    }
    return themeMode === 'dark';
  }, [themeMode, systemColorScheme]);

  const setThemeMode = useCallback((mode) => {
    if (!isValidThemeMode(mode)) return;
    setThemeModeState(mode);
    saveThemeMode(mode);
  }, []);

  const updateField = useCallback((field, valueOrUpdater) => {
    setA11y((prev) => {
      const nextVal =
        typeof valueOrUpdater === 'function' ? valueOrUpdater(prev[field]) : Boolean(valueOrUpdater);
      const next = { ...prev, [field]: nextVal };
      persistA11y(next);
      return next;
    });
  }, []);

  const toggleColorBlindMode = useCallback(
    () => updateField('colorBlindMode', (v) => !v),
    [updateField]
  );
  const toggleHighContrast = useCallback(
    () => updateField('highContrast', (v) => !v),
    [updateField]
  );
  const toggleLargeText = useCallback(
    () => updateField('largeText', (v) => !v),
    [updateField]
  );
  const toggleReduceMotion = useCallback(
    () => updateField('reduceMotion', (v) => !v),
    [updateField]
  );

  const setTtsRate = useCallback((rate) => {
    const numericRate = Number(rate);
    if (!isValidTtsRate(numericRate)) return;
    setA11y((prev) => {
      if (prev.ttsRate === numericRate) return prev;
      const next = { ...prev, ttsRate: numericRate };
      persistA11y(next);
      return next;
    });
  }, []);

  const resetAccessibilitySettings = useCallback(() => {
    setA11y(DEFAULT_A11Y_STATE);
    persistA11y(DEFAULT_A11Y_STATE);
  }, []);

  const { colorBlindMode, highContrast, largeText, reduceMotion, ttsRate } = a11y;
  const fontScale = largeText ? 1.25 : 1.0;

  const activeColors = useMemo(() => {
    const basePalette = isDarkMode ? darkColors : defaultColors;

    if (highContrast) {
      const hcPalette = isDarkMode ? DARK_HIGH_CONTRAST_COLORS : HIGH_CONTRAST_COLORS;
      if (colorBlindMode) {
        return {
          ...hcPalette,
          success: '#38BDF8',
          warning: isDarkMode ? '#FBBF24' : '#B45309',
          danger: isDarkMode ? '#F0ABFC' : '#86198F',
        };
      }
      return hcPalette;
    }

    if (colorBlindMode) {
      return isDarkMode ? DARK_COLOR_BLIND_COLORS : COLOR_BLIND_COLORS;
    }

    return basePalette;
  }, [isDarkMode, highContrast, colorBlindMode]);

  const getScaledFontSize = useCallback(
    (baseSize) => Math.round(baseSize * fontScale),
    [fontScale]
  );

  const value = useMemo(
    () => ({
      themeMode,
      isDarkMode,
      setThemeMode,
      colorBlindMode,
      highContrast,
      largeText,
      reduceMotion,
      ttsRate: ttsRate ?? 0.9,
      fontScale,
      colors: activeColors,
      toggleColorBlindMode,
      toggleHighContrast,
      toggleLargeText,
      toggleReduceMotion,
      setTtsRate,
      resetAccessibilitySettings,
      getScaledFontSize,
    }),
    [
      themeMode,
      isDarkMode,
      setThemeMode,
      colorBlindMode,
      highContrast,
      largeText,
      reduceMotion,
      ttsRate,
      fontScale,
      activeColors,
      toggleColorBlindMode,
      toggleHighContrast,
      toggleLargeText,
      toggleReduceMotion,
      setTtsRate,
      resetAccessibilitySettings,
      getScaledFontSize,
    ]
  );

  return <AccessibilityContext.Provider value={value}>{children}</AccessibilityContext.Provider>;
}

/**
 * Hook udostępniający stan i metody dostępności cyfrowej oraz motywu.
 */
export function useAccessibility() {
  const context = useContext(AccessibilityContext);
  if (!context) {
    return {
      themeMode: 'system',
      isDarkMode: false,
      setThemeMode: () => {},
      colorBlindMode: false,
      highContrast: false,
      largeText: false,
      reduceMotion: false,
      ttsRate: 0.9,
      fontScale: 1.0,
      colors: defaultColors,
      toggleColorBlindMode: () => {},
      toggleHighContrast: () => {},
      toggleLargeText: () => {},
      toggleReduceMotion: () => {},
      setTtsRate: () => {},
      resetAccessibilitySettings: () => {},
      getScaledFontSize: (s) => s,
    };
  }
  return context;
}
