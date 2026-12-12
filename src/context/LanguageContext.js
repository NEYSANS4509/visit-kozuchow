// src/context/LanguageContext.js
import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import {
  STORAGE_KEYS,
  getLanguageSync,
  saveLanguage,
  isValidLanguage,
  migrateLegacyKeyIfNeeded,
} from '../services/storageService';

import pl from '../i18n/pl.json';
import en from '../i18n/en.json';
import de from '../i18n/de.json';

const TRANSLATIONS = { pl, en, de };

const TTS_LOCALES = {
  pl: 'pl-PL',
  en: 'en-US',
  de: 'de-DE',
};

const LanguageContext = createContext(null);

/**
 * Dostawca kontekstu językowego (LanguageProvider).
 * Umożliwia dynamiczne przełączanie języków (Polski, Angielski, Niemiecki),
 * automatyczne tłumaczenie interfejsu (i18n), asystenta AI oraz lektora TTS.
 */
export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(() => getLanguageSync() || 'pl');
  const [isLoaded, setIsLoaded] = useState(true);

  // Jednorazowa migracja starszego wyboru języka z AsyncStorage (jeśli nie ma jeszcze w SQLite)
  useEffect(() => {
    let isMounted = true;
    if (getLanguageSync() !== null) return undefined;

    migrateLegacyKeyIfNeeded(STORAGE_KEYS.LANGUAGE, (saved) => {
      if (isMounted && isValidLanguage(saved)) {
        setLanguageState(saved);
      }
    })
      .catch(() => {})
      .finally(() => {
        if (isMounted) setIsLoaded(true);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // Zmiana i trwały synchroniczny zapis wybranego języka w SQLite
  const setLanguage = useCallback((newLang) => {
    if (!isValidLanguage(newLang)) return;
    setLanguageState(newLang);
    saveLanguage(newLang);
  }, []);

  /**
   * Główna funkcja translacyjna t(key, params).
   * Obsługuje ścieżki zagnieżdżone w formacie kropkowym (np. 'settings.languageSection').
   * W przypadku braku tłumaczenia automatycznie stosuje fallback do języka polskiego.
   *
   * @param {string} keyPath - Ścieżka klucza w formacie 'sekcja.podklucz'
   * @param {object} params - Opcjonalne parametry do podstawienia {{zmienna}}
   * @returns {string|any} Przetłumaczony tekst lub struktura (np. tablica podpowiedzi)
   */
  const t = useCallback(
    (keyPath, params = {}) => {
      if (!keyPath) return '';

      const getNested = (obj, path) => {
        return path.split('.').reduce((acc, part) => (acc && acc[part] !== undefined ? acc[part] : undefined), obj);
      };

      const currentDictionary = TRANSLATIONS[language] || TRANSLATIONS.pl;
      let val = getNested(currentDictionary, keyPath);

      // Fallback do słownika polskiego, jeśli w wybranym języku brakuje klucza
      if (val === undefined && language !== 'pl') {
        val = getNested(TRANSLATIONS.pl, keyPath);
      }

      if (val === undefined) {
        return keyPath;
      }

      if (typeof val === 'string' && params && Object.keys(params).length > 0) {
        return Object.entries(params).reduce((str, [k, v]) => {
          return str.replace(new RegExp(`{{${k}}}`, 'g'), String(v));
        }, val);
      }

      return val;
    },
    [language]
  );

  /**
   * Tłumaczy pojedynczą salę ekspozycyjną (np. room_01, room_02) na aktualny język.
   */
  const translateRoom = useCallback(
    (room) => {
      if (!room || !room.id) return room;
      const roomTranslations =
        TRANSLATIONS[language]?.rooms?.[room.id] || TRANSLATIONS.pl?.rooms?.[room.id];
      if (!roomTranslations) return room;

      return {
        ...room,
        title: roomTranslations.title || room.title,
        category: roomTranslations.category || room.category,
        shortDescription: roomTranslations.shortDescription || room.shortDescription,
        fullDescription: roomTranslations.fullDescription || room.fullDescription,
        funFact: roomTranslations.funFact || room.funFact,
        openingHours: roomTranslations.openingHours || room.openingHours,
        location: room.location
          ? {
              ...room.location,
              address: roomTranslations.address || room.location.address,
            }
          : roomTranslations.address
          ? { address: roomTranslations.address }
          : room.location,
      };
    },
    [language]
  );

  /**
   * Tłumaczy dane pojedynczego zabytku (lub samodzielnej sali otwartej z QR/listy)
   * na aktualnie wybrany język, włącznie z zagnieżdżoną listą sal ekspozycyjnych.
   *
   * @param {object} place - Obiekt zabytku lub sali z PLACES
   * @returns {object} Zabytek z przetłumaczonymi polami
   */
  const translatePlace = useCallback(
    (place) => {
      if (!place || !place.id) return place;

      // Jeśli przekazano bezpośrednio obiekt sali muzealnej (np. room_01 ze skanera QR)
      if (TRANSLATIONS[language]?.rooms?.[place.id] || TRANSLATIONS.pl?.rooms?.[place.id]) {
        return translateRoom(place);
      }

      const placeTranslations =
        TRANSLATIONS[language]?.places?.[place.id] || TRANSLATIONS.pl?.places?.[place.id];

      const translatedRooms = Array.isArray(place.rooms)
        ? place.rooms.map((r) => translateRoom(r))
        : place.rooms;

      if (!placeTranslations) {
        return Array.isArray(place.rooms) ? { ...place, rooms: translatedRooms } : place;
      }

      return {
        ...place,
        title: placeTranslations.title || place.title,
        category: placeTranslations.category || place.category,
        shortDescription: placeTranslations.shortDescription || place.shortDescription,
        fullDescription: placeTranslations.fullDescription || place.fullDescription,
        funFact: placeTranslations.funFact || place.funFact,
        openingHours: placeTranslations.openingHours || place.openingHours,
        ...(Array.isArray(place.rooms) ? { rooms: translatedRooms } : {}),
      };
    },
    [language, translateRoom]
  );

  const ttsLocale = useMemo(() => TTS_LOCALES[language] || 'pl-PL', [language]);

  const value = useMemo(
    () => ({
      language,
      setLanguage,
      t,
      translatePlace,
      ttsLocale,
      isLoaded,
    }),
    [language, setLanguage, t, translatePlace, ttsLocale, isLoaded]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

/**
 * Niestandardowy hook do łatwego korzystania z lokalizacji i18n w komponentach.
 */
export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
}
