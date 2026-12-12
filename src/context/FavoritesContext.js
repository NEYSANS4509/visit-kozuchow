// src/context/FavoritesContext.js
import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import * as Haptics from 'expo-haptics';
import {
  STORAGE_KEYS,
  getFavoritesSync,
  saveFavorites,
  migrateLegacyKeyIfNeeded,
} from '../services/storageService';

const FavoritesContext = createContext({
  favoriteIds: [],
  isFavorite: () => false,
  toggleFavorite: () => {},
  clearFavorites: () => {},
  favoriteCount: 0,
});

/**
 * Kontekst zarządzania ulubionymi zabytkami i personalizowanym planem zwiedzania.
 * Zapewnia błyskawiczny synchroniczny zapis/odczyt w natywnej bazie SQLite z migracją ze starszej pamięci AsyncStorage.
 */
export function FavoritesProvider({ children }) {
  const [favoriteIds, setFavoriteIds] = useState(() => getFavoritesSync() || []);

  // Jednorazowa migracja starszych ulubionych z AsyncStorage (jeśli SQLite jest jeszcze puste)
  useEffect(() => {
    let isMounted = true;
    if (getFavoritesSync() !== null) return undefined;

    migrateLegacyKeyIfNeeded(STORAGE_KEYS.FAVORITES, (raw) => {
      if (!isMounted) return;
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setFavoriteIds(parsed.filter((id) => typeof id === 'string'));
        }
      } catch (_e) {
        // Cicha obsługa uszkodzonych danych
      }
    }).catch(() => {});

    return () => {
      isMounted = false;
    };
  }, []);

  // Sprawdzenie, czy dany obiekt znajduje się na liście ulubionych
  const isFavorite = useCallback(
    (placeId) => {
      if (!placeId) return false;
      return favoriteIds.includes(placeId);
    },
    [favoriteIds]
  );

  // Dodanie lub usunięcie obiektu z ulubionych z haptycznym potwierdzeniem
  const toggleFavorite = useCallback(async (placeId) => {
    if (!placeId) return;
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch (_e) {}

    setFavoriteIds((prev) => {
      const next = prev.includes(placeId)
        ? prev.filter((id) => id !== placeId)
        : [...prev, placeId];

      saveFavorites(next);
      return next;
    });
  }, []);

  const clearFavorites = useCallback(() => {
    setFavoriteIds([]);
    saveFavorites([]);
  }, []);

  const value = useMemo(
    () => ({
      favoriteIds,
      isFavorite,
      toggleFavorite,
      clearFavorites,
      favoriteCount: favoriteIds.length,
    }),
    [favoriteIds, isFavorite, toggleFavorite, clearFavorites]
  );

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
}

/**
 * Hook ułatwiający dostęp do kontekstu ulubionych zabytków.
 */
export function useFavorites() {
  return useContext(FavoritesContext);
}
