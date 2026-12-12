// src/services/storageService.ts
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SQLite from 'expo-sqlite';

export type AppLanguage = 'pl' | 'en' | 'de';
export type ThemeMode = 'system' | 'light' | 'dark';
export type TtsRate = 0.75 | 0.9 | 1.0 | 1.2;

export const VALID_TTS_RATES: readonly TtsRate[] = [0.75, 0.9, 1.0, 1.2];

export interface A11yPreferences {
  colorBlindMode: boolean;
  highContrast: boolean;
  largeText: boolean;
  reduceMotion: boolean;
  ttsRate: TtsRate;
}

export interface StoredChatMessage {
  id: string;
  sender: 'user' | 'ai';
  text: string;
}

export interface StoredGpsLocation {
  latitude: number;
  longitude: number;
  timestamp: number;
}

export const STORAGE_KEYS = {
  THEME: '@visit_kozuchow_theme',
  A11Y: '@visit_kozuchow_a11y',
  LANGUAGE: '@visit_kozuchow_language',
  FAVORITES: '@visit_kozuchow_favorites_v1',
  AI_CHAT: '@visit_kozuchow_ai_chat_v1',
  GPS_CACHE: '@visit_kozuchow_gps_cache_v1',
} as const;

export const DEFAULT_A11Y_PREFERENCES: A11yPreferences = {
  colorBlindMode: false,
  highContrast: false,
  largeText: false,
  reduceMotion: false,
  ttsRate: 0.9,
};

const DB_NAME = 'visit_kozuchow_kv.db';
const memoryCache = new Map<string, string>();
let dbInstance: SQLite.SQLiteDatabase | null = null;
let sqliteAvailable = false;
// Po nieudanej próbie nie otwieramy bazy ponownie przy każdym odczycie (każda próba rzuca wyjątek na wątku JS)
let initAttempted = false;

/**
 * Inicjalizuje synchroniczną bazę expo-sqlite w trybie WAL oraz ładuje cały słownik
 * klucz-wartość do pamięci podręcznej RAM, zapewniając odczyty w ~0 ms przy starcie ekranów.
 */
function ensureDatabaseInitialized(): SQLite.SQLiteDatabase | null {
  if (dbInstance) return dbInstance;
  if (initAttempted) return null;
  initAttempted = true;

  try {
    const db = SQLite.openDatabaseSync(DB_NAME);
    db.execSync(
      'PRAGMA journal_mode = WAL; CREATE TABLE IF NOT EXISTS kv_store (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);'
    );
    const rows = db.getAllSync<{ key: string; value: string }>(
      'SELECT key, value FROM kv_store'
    );
    for (const row of rows) {
      if (typeof row?.key === 'string' && typeof row?.value === 'string') {
        memoryCache.set(row.key, row.value);
      }
    }
    dbInstance = db;
    sqliteAvailable = true;
    return dbInstance;
  } catch {
    sqliteAvailable = false;
    return null;
  }
}

// Natychmiastowa synchroniczna pre-inicjalizacja podczas ładowania modułu
ensureDatabaseInitialized();

/**
 * Synchronicznie odczytuje surową wartość tekstową z bufora RAM / SQLite.
 */
export function getStringSync(key: string): string | null {
  ensureDatabaseInitialized();
  if (memoryCache.has(key)) {
    return memoryCache.get(key) ?? null;
  }
  return null;
}

/**
 * Synchronicznie zapisuje wartość tekstową do pamięci RAM oraz natywnej bazy SQLite.
 *
 * @returns true, jeśli wartość trafiła do SQLite; false, jeśli użyto awaryjnie AsyncStorage
 */
export function setStringSync(key: string, value: string): boolean {
  memoryCache.set(key, value);
  const db = ensureDatabaseInitialized();
  if (db && sqliteAvailable) {
    try {
      db.runSync('INSERT OR REPLACE INTO kv_store (key, value) VALUES (?, ?)', [key, value]);
      return true;
    } catch {
      // Awaryjne przejście na AsyncStorage poniżej
    }
  }
  AsyncStorage.setItem(key, value).catch(() => {});
  return false;
}

/**
 * Synchronicznie usuwa klucz z pamięci RAM, SQLite oraz ewentualnych pozostałości AsyncStorage.
 */
export function removeKeySync(key: string): void {
  memoryCache.delete(key);
  const db = ensureDatabaseInitialized();
  if (db && sqliteAvailable) {
    try {
      db.runSync('DELETE FROM kv_store WHERE key = ?', [key]);
    } catch {
      // Cicha obsługa błędu usunięcia z SQLite
    }
  }
  AsyncStorage.removeItem(key).catch(() => {});
}

/**
 * Synchronicznie parsuje wartość JSON z bufora RAM / SQLite.
 */
export function getJsonSync<T>(key: string): T | null {
  const raw = getStringSync(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/**
 * Synchronicznie serializuje i zapisuje obiekt JSON w SQLite.
 */
export function setJsonSync<T>(key: string, value: T): void {
  try {
    setStringSync(key, JSON.stringify(value));
  } catch {
    // Cicha obsługa błędu serializacji
  }
}

/**
 * Jednorazowa migracja starszych kluczy z wolnego AsyncStorage do szybkiej bazy SQLite.
 * Jeśli klucz istnieje już w SQLite, natychmiast pomija odczyt AsyncStorage.
 */
export async function migrateLegacyKeyIfNeeded(
  key: string,
  onMigrated?: (rawValue: string) => void
): Promise<string | null> {
  const existing = getStringSync(key);
  if (existing !== null) {
    return existing;
  }

  try {
    const legacyValue = await AsyncStorage.getItem(key);
    if (legacyValue !== null) {
      // Kopię w AsyncStorage usuwamy tylko wtedy, gdy wartość na pewno trafiła do SQLite.
      // Gdy SQLite nie działa, AsyncStorage jest jedynym trwałym magazynem i nie wolno go czyścić.
      const persistedInSqlite = setStringSync(key, legacyValue);
      if (persistedInSqlite) {
        AsyncStorage.removeItem(key).catch(() => {});
      }
      onMigrated?.(legacyValue);
      return legacyValue;
    }
  } catch {
    // Cicha obsługa braku/błędu AsyncStorage
  }
  return null;
}

// ============================================================================
// Wyspecjalizowane, typowane helpery dla gorących danych aplikacji
// ============================================================================

export function isValidThemeMode(value: unknown): value is ThemeMode {
  return value === 'system' || value === 'light' || value === 'dark';
}

export function getThemeModeSync(): ThemeMode | null {
  const raw = getStringSync(STORAGE_KEYS.THEME);
  return isValidThemeMode(raw) ? raw : null;
}

export function saveThemeMode(mode: ThemeMode): void {
  if (!isValidThemeMode(mode)) return;
  setStringSync(STORAGE_KEYS.THEME, mode);
}

export function isValidTtsRate(value: unknown): value is TtsRate {
  return typeof value === 'number' && VALID_TTS_RATES.includes(value as TtsRate);
}

export function normalizeA11yPreferences(raw: unknown): A11yPreferences {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_A11Y_PREFERENCES };
  }
  const obj = raw as Partial<A11yPreferences>;
  return {
    colorBlindMode: Boolean(obj.colorBlindMode),
    highContrast: Boolean(obj.highContrast),
    largeText: Boolean(obj.largeText),
    reduceMotion: Boolean(obj.reduceMotion),
    ttsRate: isValidTtsRate(obj.ttsRate) ? obj.ttsRate : DEFAULT_A11Y_PREFERENCES.ttsRate,
  };
}

export function getA11yPreferencesSync(): A11yPreferences | null {
  const parsed = getJsonSync<Partial<A11yPreferences>>(STORAGE_KEYS.A11Y);
  if (!parsed || typeof parsed !== 'object') return null;
  return normalizeA11yPreferences(parsed);
}

export function saveA11yPreferences(prefs: A11yPreferences): void {
  setJsonSync(STORAGE_KEYS.A11Y, normalizeA11yPreferences(prefs));
}

export function isValidLanguage(value: unknown): value is AppLanguage {
  return value === 'pl' || value === 'en' || value === 'de';
}

export function getLanguageSync(): AppLanguage | null {
  const raw = getStringSync(STORAGE_KEYS.LANGUAGE);
  return isValidLanguage(raw) ? raw : null;
}

export function saveLanguage(lang: AppLanguage): void {
  if (!isValidLanguage(lang)) return;
  setStringSync(STORAGE_KEYS.LANGUAGE, lang);
}

export function getFavoritesSync(): string[] | null {
  const parsed = getJsonSync<unknown>(STORAGE_KEYS.FAVORITES);
  if (!Array.isArray(parsed)) return null;
  return parsed.filter((id): id is string => typeof id === 'string');
}

export function saveFavorites(ids: string[]): void {
  setJsonSync(STORAGE_KEYS.FAVORITES, ids);
}

export function getChatHistorySync(limit = 30): StoredChatMessage[] | null {
  const parsed = getJsonSync<unknown>(STORAGE_KEYS.AI_CHAT);
  if (!Array.isArray(parsed) || parsed.length === 0) return null;
  const sanitized = parsed
    .filter(
      (m): m is StoredChatMessage =>
        Boolean(m) &&
        typeof m === 'object' &&
        typeof (m as StoredChatMessage).id === 'string' &&
        ((m as StoredChatMessage).sender === 'user' || (m as StoredChatMessage).sender === 'ai') &&
        typeof (m as StoredChatMessage).text === 'string'
    )
    .slice(-limit);
  return sanitized.length > 0 ? sanitized : null;
}

export function saveChatHistory(messages: StoredChatMessage[], limit = 30): void {
  if (messages.length <= 1) {
    removeKeySync(STORAGE_KEYS.AI_CHAT);
    return;
  }
  setJsonSync(STORAGE_KEYS.AI_CHAT, messages.slice(-limit));
}

export function clearChatHistory(): void {
  removeKeySync(STORAGE_KEYS.AI_CHAT);
}

export function getPersistedGpsLocationSync(): StoredGpsLocation | null {
  const parsed = getJsonSync<Partial<StoredGpsLocation>>(STORAGE_KEYS.GPS_CACHE);
  if (
    parsed &&
    typeof parsed.latitude === 'number' &&
    typeof parsed.longitude === 'number' &&
    typeof parsed.timestamp === 'number'
  ) {
    return {
      latitude: parsed.latitude,
      longitude: parsed.longitude,
      timestamp: parsed.timestamp,
    };
  }
  return null;
}

export function savePersistedGpsLocation(loc: StoredGpsLocation): void {
  if (typeof loc.latitude !== 'number' || typeof loc.longitude !== 'number') return;
  setJsonSync(STORAGE_KEYS.GPS_CACHE, loc);
}

export function clearPersistedGpsLocation(): void {
  removeKeySync(STORAGE_KEYS.GPS_CACHE);
}

/**
 * Usuwa wszystkie zapisane lokalnie dane użytkownika (ulubione, historię czatu AI i cache GPS).
 * Zachowuje preferencje wyglądu, języka i dostępności (WCAG).
 */
export function clearAllUserDataSync(): void {
  removeKeySync(STORAGE_KEYS.FAVORITES);
  removeKeySync(STORAGE_KEYS.AI_CHAT);
  removeKeySync(STORAGE_KEYS.GPS_CACHE);
}
