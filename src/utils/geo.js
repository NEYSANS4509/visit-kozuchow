// src/utils/geo.js
import { Linking, Platform } from 'react-native';
import * as Location from 'expo-location';
import { PLACES } from '../data/places';
import {
  getPersistedGpsLocationSync,
  savePersistedGpsLocation,
  clearPersistedGpsLocation,
} from '../services/storageService';

const LOCATION_CACHE_TTL_MS = 60000;
const PERSISTED_GPS_MAX_AGE_MS = 24 * 60 * 60 * 1000;

const persistedGps = getPersistedGpsLocationSync();
const isPersistedValid =
  persistedGps && Date.now() - persistedGps.timestamp < PERSISTED_GPS_MAX_AGE_MS;

let cachedCoords = isPersistedValid
  ? { latitude: persistedGps.latitude, longitude: persistedGps.longitude }
  : null;
let cachedTimestamp = isPersistedValid ? persistedGps.timestamp : 0;

/**
 * Zwraca ostatnio zapamiętane w pamięci RAM / SQLite współrzędne GPS turysty (0 ms opóźnienia).
 *
 * @returns {{ latitude: number, longitude: number } | null}
 */
export function getCachedUserLocation() {
  if (!cachedCoords) return null;
  return { ...cachedCoords };
}

/**
 * Zapisuje aktualną pozycję GPS turysty w pamięci RAM oraz trwałej bazie SQLite.
 *
 * @param {{ latitude: number, longitude: number } | null} coords - Współrzędne GPS
 */
export function updateCachedUserLocation(coords) {
  if (coords && typeof coords.latitude === 'number' && typeof coords.longitude === 'number') {
    const now = Date.now();
    cachedCoords = { latitude: coords.latitude, longitude: coords.longitude };
    cachedTimestamp = now;
    savePersistedGpsLocation({
      latitude: coords.latitude,
      longitude: coords.longitude,
      timestamp: now,
    });
  }
}

/**
 * Czyści zapamiętaną pozycję GPS użytkownika z pamięci RAM oraz bazy SQLite.
 */
export function clearCachedUserLocation() {
  cachedCoords = null;
  cachedTimestamp = 0;
  clearPersistedGpsLocation();
}

/**
 * Automatycznie optymalizuje kolejność przystanków na trasie metodą najbliższego sąsiada (Nearest-Neighbor),
 * zaczynając od najbliższego zabytku względem aktualnej pozycji GPS turysty.
 *
 * @param {string[]} placeIds - Lista identyfikatorów zabytków
 * @param {{ latitude: number, longitude: number } | null} [startCoords=null] - Opcjonalna pozycja startowa GPS
 * @returns {string[]} Posortowana tablica identyfikatorów
 */
export function optimizeRouteOrderByGps(placeIds, startCoords = null) {
  if (!Array.isArray(placeIds) || placeIds.length === 0) return [];

  const uniqueIds = [];
  for (const id of placeIds) {
    if (typeof id === 'string' && !uniqueIds.includes(id)) {
      uniqueIds.push(id);
    }
  }
  if (uniqueIds.length <= 1) return uniqueIds;

  const validPlaces = uniqueIds
    .map((id) => PLACES.find((p) => p.id === id))
    .filter((p) => Boolean(p && p.location?.latitude != null && p.location?.longitude != null));

  if (validPlaces.length <= 1) return uniqueIds;

  const origin =
    startCoords && typeof startCoords.latitude === 'number' && typeof startCoords.longitude === 'number'
      ? startCoords
      : getCachedUserLocation();

  const remaining = [...validPlaces];
  const ordered = [];

  if (origin) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const dist = getDistanceMeters(
        origin.latitude,
        origin.longitude,
        remaining[i].location.latitude,
        remaining[i].location.longitude
      );
      if (dist != null && dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    ordered.push(remaining.splice(bestIdx, 1)[0]);
  } else {
    ordered.push(remaining.shift());
  }

  while (remaining.length > 0) {
    const last = ordered[ordered.length - 1];
    let nearestIdx = 0;
    let minDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const dist = getDistanceMeters(
        last.location.latitude,
        last.location.longitude,
        remaining[i].location.latitude,
        remaining[i].location.longitude
      );
      if (dist != null && dist < minDist) {
        minDist = dist;
        nearestIdx = i;
      }
    }
    ordered.push(remaining.splice(nearestIdx, 1)[0]);
  }

  const orderedIds = ordered.map((p) => p.id);
  for (const id of uniqueIds) {
    if (!orderedIds.includes(id)) {
      orderedIds.push(id);
    }
  }
  return orderedIds;
}

/**
 * Błyskawicznie pobiera lokalizację GPS użytkownika:
 * 1. Natychmiast emituje świeżą pozycję z cache RAM lub z ostatniej znanej pozycji OS (getLastKnownPositionAsync, ~5 ms).
 * 2. W tle lub przy braku/przestarzałym cache odświeża dokładną pozycję przez getCurrentPositionAsync.
 *
 * @param {object} [options]
 * @param {boolean} [options.askPermission=false] - Czy poprosić użytkownika o uprawnienia, jeśli jeszcze ich nie nadano
 * @param {function} [options.onLocation] - Wywołanie zwrotne z obiektem { latitude, longitude }
 * @returns {Promise<{ coords: { latitude: number, longitude: number } | null, granted: boolean }>}
 */
export async function resolveFastUserLocation({ askPermission = false, onLocation } = {}) {
  try {
    let { status } = await Location.getForegroundPermissionsAsync();
    if (status !== 'granted' && askPermission) {
      const req = await Location.requestForegroundPermissionsAsync();
      status = req.status;
    }
    if (status !== 'granted') {
      return { coords: null, granted: false };
    }

    const isCacheFresh = cachedCoords && Date.now() - cachedTimestamp < LOCATION_CACHE_TTL_MS;
    if (cachedCoords) {
      onLocation?.({ ...cachedCoords });
      if (isCacheFresh) {
        return { coords: { ...cachedCoords }, granted: true };
      }
    } else {
      const lastKnown = await Location.getLastKnownPositionAsync({ maxAge: 300000 }).catch(
        () => null
      );
      if (lastKnown?.coords) {
        const quickCoords = {
          latitude: lastKnown.coords.latitude,
          longitude: lastKnown.coords.longitude,
        };
        updateCachedUserLocation(quickCoords);
        onLocation?.(quickCoords);
      }
    }

    const fresh = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    if (fresh?.coords) {
      const freshCoords = {
        latitude: fresh.coords.latitude,
        longitude: fresh.coords.longitude,
      };
      updateCachedUserLocation(freshCoords);
      onLocation?.(freshCoords);
      return { coords: freshCoords, granted: true };
    }

    return { coords: getCachedUserLocation(), granted: true };
  } catch {
    return { coords: getCachedUserLocation(), granted: false };
  }
}

/**
 * Oblicza dokładną odległość w metrach między dwoma punktami GPS za pomocą wzoru haversine.
 *
 * @param {number} lat1 - Szerokość geograficzna punktu 1
 * @param {number} lon1 - Długość geograficzna punktu 1
 * @param {number} lat2 - Szerokość geograficzna punktu 2
 * @param {number} lon2 - Długość geograficzna punktu 2
 * @returns {number|null} Zaokrąglony dystans w metrach lub null przy braku danych
 */
export function getDistanceMeters(lat1, lon1, lat2, lon2) {
  if (lat1 == null || lon1 == null || lat2 == null || lon2 == null) return null;
  const R = 6371e3; // Promień Ziemi w metrach
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(R * c);
}

/**
 * Formatuje odległość w metrach na zwięzły, czytelny tekst (np. "240 m" lub "1.4 km").
 *
 * @param {number|null} meters - Odległość w metrach
 * @returns {string|null}
 */
export function formatDistance(meters) {
  if (meters == null || isNaN(meters)) return null;
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${(meters / 1000).toFixed(1)} km`;
}

/**
 * Oblicza azymut geograficzny (bearing) w stopniach (0° - 360°) od pozycji turysty do celu.
 * 0° = Północ (N), 90° = Wschód (E), 180° = Południe (S), 270° = Zachód (W).
 *
 * @param {number} lat1 - Szerokość geograficzna turysty
 * @param {number} lon1 - Długość geograficzna turysty
 * @param {number} lat2 - Szerokość geograficzna celu
 * @param {number} lon2 - Długość geograficzna celu
 * @returns {number|null} Azymut w stopniach [0, 360)
 */
export function getBearingDegrees(lat1, lon1, lat2, lon2) {
  if (lat1 == null || lon1 == null || lat2 == null || lon2 == null) return null;

  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

  const y = Math.sin(deltaLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(deltaLambda);

  const theta = Math.atan2(y, x);
  return ((theta * 180) / Math.PI + 360) % 360;
}

/**
 * Zwraca symbol kierunku świata (8-punktowa róża wiatrów) dla podanego azymutu w stopniach.
 *
 * @param {number|null} bearing - Azymut w stopniach (0 - 360)
 * @param {string} language - Kod języka ('pl', 'en', 'de')
 * @returns {string} Skrót kierunku świata
 */
export function getCardinalDirection(bearing, language = 'pl') {
  if (bearing == null || isNaN(bearing)) return '';

  const dirsPl = ['PN', 'PN-WSCH', 'WSCH', 'PD-WSCH', 'PD', 'PD-ZACH', 'ZACH', 'PN-ZACH'];
  const dirsEn = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const dirsDe = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'];

  const list = language === 'pl' ? dirsPl : language === 'de' ? dirsDe : dirsEn;
  const index = Math.round(((bearing % 360) / 45)) % 8;
  return list[index];
}

/**
 * Zwraca nazwę ikony Ionicons dla kanonicznego identyfikatora kategorii zabytku.
 * Działa niezależnie od aktualnie wybranego języka interfejsu.
 *
 * @param {string} categoryId - Kanoniczny klucz kategorii ('monuments' | 'architecture' | 'memorials' | 'nature')
 * @returns {string} Nazwa ikony Ionicons
 */
export function getCategoryIconName(categoryId) {
  switch (categoryId) {
    case 'monuments':
      return 'business';
    case 'architecture':
      return 'library';
    case 'memorials':
      return 'flower';
    case 'nature':
      return 'leaf';
    default:
      return 'trail-sign';
  }
}

/**
 * Uruchamia zewnętrzną nawigację pieszą krok po kroku (Google Maps na Androidzie, Apple Maps na iOS)
 * z bezpiecznym powrotem do uniwersalnego linku HTTPS przeglądarki.
 *
 * @param {number} latitude - Szerokość geograficzna celu
 * @param {number} longitude - Długość geograficzna celu
 * @param {string} [label] - Opcjonalna nazwa zabytku
 */
export async function openExternalWalkingDirections(latitude, longitude, label = '') {
  if (latitude == null || longitude == null) return;

  const encodedLabel = encodeURIComponent(label || 'Kożuchów');
  const webFallbackUrl = `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}&travelmode=walking`;

  const nativeUrl = Platform.select({
    ios: `http://maps.apple.com/?daddr=${latitude},${longitude}&dirflg=w&q=${encodedLabel}`,
    android: `google.navigation:q=${latitude},${longitude}&mode=w`,
    default: webFallbackUrl,
  });

  try {
    const canOpen = await Linking.canOpenURL(nativeUrl);
    if (canOpen) {
      await Linking.openURL(nativeUrl);
      return;
    }
  } catch (_e) {}

  try {
    await Linking.openURL(webFallbackUrl);
  } catch (_e) {}
}

/**
 * Oblicza łączny dystans (w metrach) i szacowany czas zwiedzania (w minutach) dla trasy.
 *
 * @param {string[]} ids - Lista identyfikatorów zabytków na trasie
 * @returns {{ distanceMeters: number, estimatedMinutes: number }}
 */
export function calculateRouteStats(ids) {
  if (!Array.isArray(ids) || ids.length === 0) {
    return { distanceMeters: 0, estimatedMinutes: 0 };
  }

  const placesList = ids
    .map((id) => PLACES.find((p) => p.id === id))
    .filter((p) => Boolean(p && p.location?.latitude && p.location?.longitude));

  if (placesList.length === 0) return { distanceMeters: 0, estimatedMinutes: 0 };

  let totalMeters = 0;
  for (let i = 0; i < placesList.length - 1; i++) {
    totalMeters +=
      getDistanceMeters(
        placesList[i].location.latitude,
        placesList[i].location.longitude,
        placesList[i + 1].location.latitude,
        placesList[i + 1].location.longitude
      ) || 0;
  }

  const walkMinutes = Math.round((totalMeters / 1000) * 12);
  const sightMinutes = placesList.length * 15;
  return {
    distanceMeters: totalMeters,
    estimatedMinutes: Math.max(15, walkMinutes + sightMinutes),
  };
}
