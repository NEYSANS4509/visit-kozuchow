// src/services/placesService.js
import { PLACES } from '../data/places';

/**
 * Warstwa serwisowa (Wzorzec Repository) do natychmiastowej obsługi bazy danych o zabytkach i salach ekspozycyjnych.
 * Zapewnia natychmiastowy, synchroniczny odczyt danych bez narzutu asynchroniczności (0 ms).
 */
export const placesService = {
  /**
   * Synchroniczne pobranie obiektu lub sali po ID (dla sal automatycznie dziedziczy współrzędne obiektu nadrzędnego).
   *
   * @param {string} id - Identyfikator rekordu (np. 'place_01' lub 'room_01')
   * @returns {Object|null} Znaleziony rekord lub null
   */
  getPlaceByIdSync: (id) => {
    if (!id) return null;

    let foundPlace = PLACES.find((item) => item.id === id);

    if (!foundPlace) {
      for (const place of PLACES) {
        if (Array.isArray(place.rooms)) {
          const matchingRoom = place.rooms.find((room) => room.id === id);
          if (matchingRoom) {
            foundPlace = {
              ...matchingRoom,
              parentPlaceId: place.id,
              location: {
                latitude: place.location?.latitude,
                longitude: place.location?.longitude,
                ...matchingRoom.location,
              },
            };
            break;
          }
        }
      }
    }

    return foundPlace ? { ...foundPlace } : null;
  },

  /**
   * Synchroniczne wyszukiwanie miejsca lub sali na podstawie odczytanego kodu QR.
   * Dla sal wewnętrznych dołącza współrzędne GPS budynku nadrzędnego.
   *
   * @param {string} rawQrCode - Surowa wartość odczytana z kamery lub wpisana ręcznie
   * @returns {Object|null} Znaleziony obiekt lub null
   */
  getPlaceByQrCodeSync: (rawQrCode) => {
    const sanitizedCode = rawQrCode?.trim().toLowerCase();
    if (!sanitizedCode) return null;

    // 1. Sprawdzenie dokładnego dopasowania głównych obiektów
    let foundPlace = PLACES.find(
      (item) => item.qrCode?.trim().toLowerCase() === sanitizedCode
    );

    // 2. Sprawdzenie dokładnego dopasowania sal wewnętrznych (rooms)
    if (!foundPlace) {
      for (const place of PLACES) {
        if (Array.isArray(place.rooms)) {
          const matchingRoom = place.rooms.find(
            (room) => room.qrCode?.trim().toLowerCase() === sanitizedCode
          );
          if (matchingRoom) {
            foundPlace = {
              ...matchingRoom,
              parentPlaceId: place.id,
              location: {
                latitude: place.location?.latitude,
                longitude: place.location?.longitude,
                ...matchingRoom.location,
              },
            };
            break;
          }
        }
      }
    }

    return foundPlace ? { ...foundPlace } : null;
  },

  /**
   * Uniwersalne synchroniczne rozpoznawanie zabytku lub sali z dowolnego ciągu znaków
   * (kod QR z kamerki, wpisanie ręczne lub ścieżka Deep Link np. visitkozuchow://place/place_01).
   *
   * @param {string} rawInput - Surowy tekst z QR skanera, pola ręcznego lub URL deep linku
   * @returns {Object|null} Znaleziony obiekt lub null
   */
  resolvePlaceFromStringSync: (rawInput) => {
    if (!rawInput) return null;

    let decoded = String(rawInput);
    try {
      decoded = decodeURIComponent(decoded);
    } catch (_e) {
      // Ignoruj błędy dekodowania uszkodzonego URI
    }

    const raw = decoded
      .replace(/[\u0000-\u001F\u007F]/g, '')
      .trim()
      .slice(0, 256);
    if (!raw) return null;

    let foundPlace = placesService.getPlaceByQrCodeSync(raw);

    if (!foundPlace) {
      foundPlace = placesService.getPlaceByIdSync(raw);
    }

    if (!foundPlace) {
      const lowerRaw = raw.toLowerCase();
      for (const p of PLACES) {
        if (
          (p.qrCode && lowerRaw.includes(p.qrCode.toLowerCase())) ||
          (p.id && lowerRaw.includes(p.id.toLowerCase()))
        ) {
          foundPlace = { ...p };
          break;
        }
        if (Array.isArray(p.rooms)) {
          const matchingRoom = p.rooms.find(
            (r) =>
              (r.qrCode && lowerRaw.includes(r.qrCode.toLowerCase())) ||
              (r.id && lowerRaw.includes(r.id.toLowerCase()))
          );
          if (matchingRoom) {
            foundPlace = {
              ...matchingRoom,
              parentPlaceId: p.id,
              location: {
                latitude: p.location?.latitude,
                longitude: p.location?.longitude,
                ...matchingRoom.location,
              },
            };
            break;
          }
        }
      }
    }

    return foundPlace;
  },
};
