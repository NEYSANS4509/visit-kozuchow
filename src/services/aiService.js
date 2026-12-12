// src/services/aiService.js
import Constants from 'expo-constants';
import { generateSystemPrompt, generateOfflineFallbackResponse } from '../data/aiKnowledge';

const MAX_USER_PROMPT_LENGTH = 500;

/**
 * Opcjonalny adres serwera pośredniczącego (np. Cloudflare Worker / Edge Proxy).
 * Po skonfigurowaniu EXPO_PUBLIC_AI_PROXY_URL klucz Groq API nie musi w ogóle znajdować się w pliku APK/IPA.
 */
function getAiProxyUrl() {
  const isDev = typeof __DEV__ !== 'undefined' && __DEV__;

  if (typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_AI_PROXY_URL) {
    const url = process.env.EXPO_PUBLIC_AI_PROXY_URL.trim();
    if (url.startsWith('https://') || (isDev && url.startsWith('http://'))) {
      return url;
    }
  }

  const extraUrl = Constants.expoConfig?.extra?.aiProxyUrl;
  if (
    typeof extraUrl === 'string' &&
    (extraUrl.startsWith('https://') || (isDev && extraUrl.startsWith('http://')))
  ) {
    return extraUrl.trim();
  }

  return '';
}

/**
 * Bezpieczne pobieranie klucza dostępowego do Groq API (używane, gdy nie ustawiono serwera Proxy).
 */
function getGroqApiKey() {
  if (typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_GROQ_API_KEY) {
    const envKey = process.env.EXPO_PUBLIC_GROQ_API_KEY.trim();
    if (envKey && envKey !== 'undefined' && envKey.length > 15) {
      return envKey;
    }
  }

  const extraKey = Constants.expoConfig?.extra?.groqApiKey;
  if (typeof extraKey === 'string' && extraKey.trim().length > 15) {
    return extraKey.trim();
  }

  return '';
}

/**
 * Oczyszcza tekst wejściowy użytkownika z niebezpiecznych znaków sterujących oraz fałszywych znaczników
 * nawigacyjnych ([LINK:...], [ROUTE:...]), ograniczając długość zapytania do MAX_USER_PROMPT_LENGTH.
 *
 * @param {string} raw - Surowy tekst wpisany przez użytkownika
 * @returns {string} Oczyszczony tekst
 */
export function sanitizeUserPrompt(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\[\s*(?:LINK|ROUTE)\s*:[^\]]*\]/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_USER_PROMPT_LENGTH);
}

/**
 * Główny model językowy (Open Source Reasoning Model).
 * Wymaga parametru reasoning_effort: 'low', aby wewnętrzne tokeny myślenia
 * nie wyczerpywały limitu max_tokens.
 */
const PRIMARY_MODEL = 'openai/gpt-oss-20b';

/**
 * Zapasowy model językowy (o wysokiej dostępności i zerowym narzucie reasoning tokens).
 * Uruchamiany automatycznie w przypadku niedostępności lub błędu modelu podstawowego.
 */
const FALLBACK_MODEL = 'qwen/qwen3.8-27b';

/**
 * Pomocnicza funkcja wysyłająca zapytanie do modelu przez Proxy (zalecane produkcyjnie)
 * lub bezpośrednio do infrastruktury Groq API z limitem czasu (AbortController timeout).
 * Rozróżnia błędy sieciowe/timeout (isNetworkError: true) od błędów HTTP/modelu,
 * aby przy braku internetu natychmiast przejść do silnika offline bez kolejnego czekania.
 *
 * @returns {Promise<{ content: string | null, isNetworkError: boolean }>}
 */
async function callGroqModel(model, messages, options = {}, timeoutMs = 7000) {
  const proxyUrl = getAiProxyUrl();
  const apiKey = getGroqApiKey();

  if (!proxyUrl && (!apiKey || apiKey.length < 15)) {
    return { content: null, isNetworkError: true };
  }

  const endpoint = proxyUrl || 'https://api.groq.com/openai/v1/chat/completions';
  const headers = {
    'Content-Type': 'application/json',
  };

  if (!proxyUrl && apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const payload = {
      model,
      messages,
      temperature: 0.5,
      max_tokens: 1200,
      ...options,
    };

    const response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    clearTimeout(timer);

    if (!response.ok) {
      return { content: null, isNetworkError: false };
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content?.trim();

    return { content: content || null, isNetworkError: false };
  } catch (_error) {
    clearTimeout(timer);
    return { content: null, isNetworkError: true };
  }
}

let lastResponseSource = 'online';

/**
 * Zwraca informację o źródle ostatniej wygenerowanej odpowiedzi AI ('online' | 'offline').
 */
export function getLastAiResponseSource() {
  return lastResponseSource;
}

/**
 * Wysyła zapytanie użytkownika do asystenta AI z wielopoziomowym systemem odporności na awarie:
 * 1. Poziom 1: Podstawowy model 'openai/gpt-oss-20b' (reasoning_effort: 'low', timeout 7s).
 * 2. Poziom 2: Zapasowy model 'qwen/qwen3.8-27b' (wywoływany tylko gdy sieć działa, a model główny odrzucił żądanie).
 * 3. Poziom 3: Wbudowany lokalny silnik wiedzy offline (Offline Failsafe Engine).
 */
export async function sendChatMessage(
  userText,
  previousMessages = [],
  userLocation = null,
  language = 'pl',
  onSourceResolved = null
) {
  const cleanUserText = sanitizeUserPrompt(userText);
  if (!cleanUserText) return null;

  const notifySource = (source) => {
    lastResponseSource = source;
    if (typeof onSourceResolved === 'function') {
      try {
        onSourceResolved(source);
      } catch (_e) {}
    }
  };

  try {
    const systemPrompt = generateSystemPrompt(userLocation, language);

    const formattedHistory = (previousMessages || [])
      .slice(-6)
      .map((msg) => ({
        role: msg.sender === 'user' ? 'user' : 'assistant',
        content:
          msg.sender === 'user'
            ? sanitizeUserPrompt(msg.text)
            : String(msg.text || '').slice(0, 1200),
      }))
      .filter((msg) => msg.content.length > 0);

    const conversationMessages = [
      { role: 'system', content: systemPrompt },
      ...formattedHistory,
      { role: 'user', content: cleanUserText },
    ];

    const primaryRes = await callGroqModel(
      PRIMARY_MODEL,
      conversationMessages,
      { reasoning_effort: 'low', max_tokens: 1200 },
      7000
    );

    let answer = primaryRes.content;

    // Drugą próbę podejmujemy wyłącznie przy błędzie API/modelu — gdy sieć leży, nie tracimy czasu na drugi timeout
    if (!answer && !primaryRes.isNetworkError) {
      const fallbackRes = await callGroqModel(
        FALLBACK_MODEL,
        conversationMessages,
        { max_tokens: 1000 },
        6000
      );
      answer = fallbackRes.content;
    }

    if (answer) {
      notifySource('online');
      return answer;
    }

    notifySource('offline');
    return generateOfflineFallbackResponse(cleanUserText, userLocation, language);
  } catch (_error) {
    notifySource('offline');
    return generateOfflineFallbackResponse(cleanUserText, userLocation, language);
  }
}
