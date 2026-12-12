// src/utils/speech.js
import * as Speech from 'expo-speech';

const voiceCache = {};

/**
 * Rozwija typowe polskie skróty historyczne i językowe oraz porządkuje białe znaki,
 * aby syntezator mowy (Text-to-Speech) czytał płynnie i nie zatrzymywał się na kropkach.
 *
 * @param {string} rawText - Tekst wejściowy ze skrótami
 * @param {string} [langCode='pl'] - Kod języka ('pl', 'en', 'de')
 * @returns {string} Znormalizowany tekst gotowy do odczytu
 */
export function normalizeTextForSpeech(rawText, langCode = 'pl') {
  if (!rawText || typeof rawText !== 'string') return '';

  const collapsed = rawText.replace(/\s+/g, ' ').trim();
  if (langCode !== 'pl') {
    return collapsed;
  }

  return collapsed
    .replace(/\bpw\.\s*/gi, 'pod wezwaniem ')
    .replace(/\bNMP\b/g, 'Najświętszej Maryi Panny')
    .replace(/\bśw\.\s*/gi, 'świętego ')
    .replace(/\bul\.\s*/gi, 'ulica ')
    .replace(/(\d+)\s*r\./gi, '$1 roku')
    .replace(/(\d+)\s*w\./gi, '$1 wieku')
    .replace(/\bnp\.\s*/gi, 'na przykład ')
    .replace(/\btzw\.\s*/gi, 'tak zwany ')
    .replace(/\bok\.\s*/gi, 'około ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Dzieli znormalizowany tekst na pojedyncze zdania, aby umożliwić pauzowanie i wznawianie
 * audioprzewodnika od bieżącego zdania wraz ze śledzeniem postępu.
 *
 * @param {string} cleanedText - Znormalizowany tekst do odczytu
 * @returns {string[]} Tablica niepustych zdań
 */
export function splitTextIntoSentences(cleanedText) {
  if (!cleanedText || typeof cleanedText !== 'string') return [];

  return cleanedText
    .replace(/\s+/g, ' ')
    .trim()
    .replace(
      /(?<!(?:^|[\s(])(?:St|ca|approx|cf|z\.\s?B|Jh|Str|ok|ul|św|pw|np|r|w))([.!?…])\s+(?!B\.)/gi,
      '$1\u0000'
    )
    .split('\u0000')
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 0);
}

/**
 * Wyszukuje najlepszy dostępny głos w systemie dla danego języka (Enhanced, Premium lub Siri)
 * i zapisuje wynik w pamięci podręcznej RAM, eliminując wielokrotne zapytania do OS.
 *
 * @param {string} [langCode='pl'] - Kod języka ('pl', 'en', 'de')
 * @returns {Promise<string|null>} Identyfikator głosu lub null
 */
export async function getBestVoiceForLanguage(langCode = 'pl') {
  const key = String(langCode || 'pl').toLowerCase();
  if (key in voiceCache) {
    return voiceCache[key];
  }

  try {
    const availableVoices = await Speech.getAvailableVoicesAsync();
    const matchingVoices = availableVoices.filter((v) =>
      v.language?.toLowerCase().startsWith(key)
    );

    if (matchingVoices.length === 0) {
      voiceCache[key] = null;
      return null;
    }

    const highQualityVoice = matchingVoices.find((v) => {
      const q = String(v.quality || '').toLowerCase();
      const n = String(v.name || '').toLowerCase();
      return q === 'enhanced' || q === 'premium' || n.includes('siri') || n.includes('enhanced');
    });

    const selectedId = highQualityVoice?.identifier || matchingVoices[0].identifier || null;
    voiceCache[key] = selectedId;
    return selectedId;
  } catch {
    return null;
  }
}
