// src/theme/colors.js
/**
 * Główna paleta kolorystyczna aplikacji Visit Kożuchów (Tryb Jasny).
 * Zawiera kolory podstawowe, odcienie tekstu, tła oraz barwy stanu (WCAG 2.1 AA).
 */
export const colors = {
  primary: '#408DD4',
  onPrimary: '#FFFFFF',
  primaryLight: '#EBF3FA',
  primaryAccessible: '#1A66A8', // Kontrast > 5.2:1 na jasnym tle (spełnia wytyczne WCAG AA)
  white: '#FFFFFF',

  textPrimary: '#1C1C1E',
  textSecondary: '#4B5563',
  textDark: '#1E293B',
  textMuted: '#64748B',

  borderLight: '#E2E8F0',
  borderMuted: '#94A3B8',
  surfaceMuted: '#F1F5F9',
  backgroundLight: '#F8FAFC',
  danger: '#EF4444',
  dangerSoft: '#FEE2E2',
  dangerText: '#DC2626',
  aiAccent: '#2563EB', // Czysty, nowoczesny błękit dla asystenta AI (bez purpury)
};

/**
 * Prawdziwie ciemna paleta kolorystyczna (Onyx / Black Cat Dark Mode).
 * Zbudowana na palecie głębokich czerni i grafitów:
 * - #0E0F14: Aksamitne, głębokie tło ekranu (brak niebiesko-fioletowych zafarbów)
 * - #242424: Eleganckie tło kart i powierzchni (surface)
 * - #333333: Krawędzie, obramowania i linie podziału
 * - #4A4A4A: Dyskretne ramki drugorzędne i ikony
 * - #000000: Czysta czerń dla ekranów o wysokim kontraście i elementów multimedialnych
 */
export const darkColors = {
  primary: '#38BDF8', // Sky-400: świeży, wyrazisty błękit o doskonałej czytelności na czerni
  onPrimary: '#0E0F14',
  primaryLight: '#1A2430', // Dyskretne, ciemne tło aktywnego chipa / etykiety
  primaryAccessible: '#38BDF8',
  white: '#242424', // Black Cat #242424: eleganckie grafitowe tło kart, modalnych okien i nawigacji

  textPrimary: '#F3F4F6', // Neutralna, czysta biel/szarość (brak fioletowego zafarbu)
  textSecondary: '#A1A1AA', // Neutralny szary tekst pomocniczy
  textDark: '#FFFFFF', // Czysta biel dla nagłówków
  textMuted: '#71717A', // Stonowane, czytelne podpisy

  borderLight: '#333333', // Black Cat #333333: eleganckie ciemne obramowania
  borderMuted: '#4A4A4A', // Black Cat #4A4A4A: dyskretne linie podziału
  surfaceMuted: '#16171B', // Bardzo ciemne tło pól wyszukiwania i formularzy
  backgroundLight: '#0E0F14', // Black Cat #0E0F14: głęboka, nasycona czerń tła
  danger: '#F87171',
  dangerSoft: '#381616',
  dangerText: '#FCA5A5',
  aiAccent: '#38BDF8', // Spójny błękit lodu dla asystenta AI (eliminacja purpury)
  highContrastBorder: '#FFFFFF',
};
