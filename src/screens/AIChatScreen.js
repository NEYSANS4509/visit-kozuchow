// src/screens/AIChatScreen.js
import React, { useState, useRef, useEffect, useCallback, useMemo, memo } from 'react';
import {
  AppState,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { FlashList } from '@shopify/flash-list';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Speech from 'expo-speech';
import * as Haptics from 'expo-haptics';
import { PLACES } from '../data/places';
import { placesService } from '../services/placesService';
import {
  sendChatMessage,
  sanitizeUserPrompt,
  getLastAiResponseSource,
} from '../services/aiService';
import {
  STORAGE_KEYS,
  getChatHistorySync,
  saveChatHistory,
  clearChatHistory,
  migrateLegacyKeyIfNeeded,
} from '../services/storageService';
import { useAccessibility } from '../context/AccessibilityContext';
import { useLanguage } from '../context/LanguageContext';
import { useScaledStyles } from '../hooks/useScale';
import { normalizeTextForSpeech, getBestVoiceForLanguage } from '../utils/speech';
import { getCachedUserLocation, resolveFastUserLocation } from '../utils/geo';
import FadeInView from '../components/FadeInView';

const SEND_COOLDOWN_MS = 1500;
const VALID_PLACE_IDS = new Set(PLACES.map((p) => p.id.toLowerCase()));

// Bezpieczne dopasowanie identyfikatora zabytku lub sali z białej listy PLACES / rooms
function findWhitelistedPlace(rawId) {
  const needle = String(rawId || '').trim().toLowerCase();
  if (!needle || needle.length > 64) return null;
  if (VALID_PLACE_IDS.has(needle)) {
    return PLACES.find((p) => p.id.toLowerCase() === needle) || null;
  }
  const resolved =
    placesService.getPlaceByIdSync(needle) || placesService.getPlaceByQrCodeSync(needle);
  if (resolved) {
    return resolved;
  }
  if (needle.length >= 4) {
    return PLACES.find((p) => p.title?.toLowerCase().includes(needle)) || null;
  }
  return null;
}

// Parsowanie tekstu wypowiedzi i wykrywanie znaczników: [ROUTE:id1,id2] oraz [LINK:id]
function parseMessageContent(rawText, translatePlace) {
  if (!rawText) return { cleanText: '', targetPlaces: [], targetRoute: null };

  let text = rawText;
  let targetRoute = null;
  const targetPlaces = [];

  // 1. Wykrywanie trasy [ROUTE:id1,id2,id3] z weryfikacją białej listy
  const routeMatch = text.match(/\[ROUTE:([^\]]+)\]/i);
  if (routeMatch) {
    const rawIds = routeMatch[1].split(',').map((s) => s.trim()).filter(Boolean);
    const uniquePlaces = [];
    for (const id of rawIds) {
      const found = findWhitelistedPlace(id);
      if (found && !uniquePlaces.some((up) => up.id === found.id)) {
        uniquePlaces.push(found);
      }
    }

    if (uniquePlaces.length > 0) {
      targetRoute = {
        placeIds: uniquePlaces.map((p) => p.id),
        count: uniquePlaces.length,
        places: uniquePlaces.map(translatePlace),
      };
    }
  }

  // 2. Wykrywanie WSZYSTKICH linków do zabytków [LINK:id] z weryfikacją białej listy
  const linkMatches = [...text.matchAll(/\[LINK:([^\]]+)\]/gi)];
  for (const match of linkMatches) {
    const foundPlace = findWhitelistedPlace(match[1]);
    if (foundPlace && !targetPlaces.some((tp) => tp.id === foundPlace.id)) {
      targetPlaces.push(translatePlace(foundPlace));
    }
  }

  // 3. Całkowite oczyszczenie tekstu ze znaczników i zwrotów wprowadzających do linków:
  text = text
    .replace(/\[LINK:[^\]]+\]/gi, '')
    .replace(/\[ROUTE:[^\]]+\]/gi, '');

  text = text
    .replace(/(?:,\s*)?(?:[Oo]to|[Pp]oniżej|[Zz]obacz|[Kk]liknij)?\s*(?:znajdziesz\s+)?(?:linki?|odnośniki?)\s*(?:do\s+obiekt[óu]w?|do\s+miejsca?|do\s+szczegółów?)?\s*[:.]?\s*$/gi, '')
    .replace(/(?:,\s*)?(?:[Вв]от|[Нн]иже|[Сс]мотрите)?\s*(?:ссылк[аиу]|линки?)\s*(?:на\s+место|на\s+объект)?\s*[:.]?\s*$/gi, '');

  // Usunięcie formatowań Markdown [Tekst](url) -> Tekst
  text = text.replace(/\[([^\]]+)\]\((?:https?:\/\/[^\)]+|#[^\)]*)\)/gi, '$1');

  // Kosmetyka interpunkcji i białych znaków
  text = text
    .replace(/\s*:\s*$/, '.')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([.,!?;:])/g, '$1')
    .trim();

  return { cleanText: text, targetPlaces, targetRoute };
}

/**
 * Memoizowany pojedynczy dymek wiadomości czatu dla listy FlashList.
 * Zapobiega zbędnemu przerysowaniu wcześniejszych wiadomości przy wpisywaniu kolejnego zapytania.
 */
const ChatMessageBubble = memo(function ChatMessageBubble({
  item,
  isThisSpeaking,
  translatePlace,
  onOpenRoute,
  onOpenPlaceOnMap,
  onOpenPlace,
  onToggleVoice,
  t,
  colors,
  highContrast,
  colorBlindMode,
  isDarkMode,
  hcBorderColor,
  getScaledFontSize,
  styles,
}) {
  const { cleanText, targetPlaces, targetRoute } = useMemo(
    () => parseMessageContent(item.text, translatePlace),
    [item.text, translatePlace]
  );
  const isUser = item.sender === 'user';
  const primaryFg = colors.onPrimary || '#FFFFFF';

  return (
    <FadeInView duration={150}>
      <View
        style={[
          styles.bubble,
          isUser
            ? [styles.userBubble, { backgroundColor: colors.primary }]
            : [
                styles.aiBubble,
                { backgroundColor: colors.white, borderColor: colors.borderLight },
                highContrast && { borderWidth: 2, borderColor: hcBorderColor },
              ],
        ]}
        accessible={true}
        accessibilityRole="text"
        accessibilityLabel={cleanText}
      >
        <Text
          style={[
            styles.bubbleText,
            isUser
              ? [styles.userText, { color: primaryFg }]
              : [styles.aiText, { color: colors.textDark }],
            { fontSize: getScaledFontSize(14), lineHeight: getScaledFontSize(21) },
          ]}
          allowFontScaling={true}
        >
          {cleanText}
        </Text>

        {/* Karta wyznaczonej trasy od asystenta AI */}
        {!isUser && targetRoute && (
          <TouchableOpacity
            style={[
              styles.placeLinkButton,
              {
                backgroundColor: isDarkMode
                  ? colorBlindMode
                    ? '#082F49'
                    : '#1A2330'
                  : colorBlindMode
                  ? '#E0F2FE'
                  : '#EFF6FF',
                borderColor: isDarkMode
                  ? colorBlindMode
                    ? '#0284C7'
                    : '#283647'
                  : colorBlindMode
                  ? '#BAE6FD'
                  : '#BFDBFE',
                borderWidth: 1,
              },
              highContrast && { borderWidth: 2, borderColor: hcBorderColor },
            ]}
            activeOpacity={0.8}
            onPress={() => onOpenRoute(targetRoute.placeIds)}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel={t('chat.showRoute', { count: targetRoute.count })}
          >
            <View style={styles.placeLinkLeft}>
              <Ionicons
                name="trail-sign"
                size={22}
                color={colorBlindMode ? '#0284C7' : isDarkMode ? '#38BDF8' : '#2563EB'}
              />
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.placeLinkText,
                    {
                      color: colorBlindMode ? '#0284C7' : isDarkMode ? '#38BDF8' : '#2563EB',
                      fontSize: getScaledFontSize(13),
                    },
                  ]}
                  numberOfLines={1}
                  allowFontScaling={true}
                >
                  {t('chat.showRoute', { count: targetRoute.count })}
                </Text>
                <Text
                  style={[
                    styles.routeLinkSubText,
                    { color: colors.textMuted, fontSize: getScaledFontSize(11) },
                  ]}
                  numberOfLines={1}
                  allowFontScaling={true}
                >
                  {targetRoute.places.map((p) => p.title).join(' → ')}
                </Text>
              </View>
            </View>
            <Ionicons
              name="chevron-forward"
              size={18}
              color={colorBlindMode ? '#0284C7' : isDarkMode ? '#38BDF8' : '#2563EB'}
            />
          </TouchableOpacity>
        )}

        {/* Karty bezpośredniego przejścia do wskazanych zabytków */}
        {!isUser &&
          targetPlaces &&
          targetPlaces.length > 0 &&
          targetPlaces.map((place) => (
            <View key={place.id} style={styles.placeCardRow}>
              <TouchableOpacity
                style={[
                  styles.placeLinkButton,
                  styles.placeLinkButtonFlex,
                  {
                    backgroundColor: isDarkMode ? '#1E2530' : colors.primaryLight,
                    borderColor: isDarkMode ? '#2D3947' : colors.borderLight,
                    borderWidth: 1,
                  },
                  highContrast && { borderWidth: 2, borderColor: hcBorderColor },
                ]}
                activeOpacity={0.8}
                onPress={() => onOpenPlaceOnMap(place.id)}
                accessible={true}
                accessibilityRole="button"
                accessibilityLabel={`${t('detail.showOnMap')}: ${place.title}`}
              >
                <View style={styles.placeLinkLeft}>
                  <Ionicons name="map" size={18} color={colors.primary} />
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        styles.placeLinkText,
                        { color: colors.primary, fontSize: getScaledFontSize(13) },
                      ]}
                      numberOfLines={1}
                      allowFontScaling={true}
                    >
                      {t('detail.showOnMap')}: {place.title}
                    </Text>
                    <Text
                      style={[
                        styles.routeLinkSubText,
                        { color: colors.textMuted, fontSize: getScaledFontSize(11) },
                      ]}
                      numberOfLines={1}
                      allowFontScaling={true}
                    >
                      {place.location?.address || place.category}
                    </Text>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.primary} />
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.placeDetailSmallBtn,
                  {
                    backgroundColor: isDarkMode ? colors.white : '#FFFFFF',
                    borderColor: colors.borderLight,
                  },
                  highContrast && { borderWidth: 2, borderColor: hcBorderColor },
                ]}
                activeOpacity={0.8}
                onPress={() => onOpenPlace(place.id)}
                accessible={true}
                accessibilityRole="button"
                accessibilityLabel={`${t('common.open')}: ${place.title}`}
              >
                <Ionicons
                  name="information-circle-outline"
                  size={20}
                  color={colors.textDark}
                />
              </TouchableOpacity>
            </View>
          ))}

        {/* Przycisk odsłuchania / zatrzymania lektora TTS */}
        {!isUser && (
          <TouchableOpacity
            style={[
              styles.speakButton,
              {
                backgroundColor: isThisSpeaking
                  ? colors.primary
                  : isDarkMode
                  ? 'rgba(56, 189, 248, 0.12)'
                  : 'rgba(64, 141, 212, 0.08)',
                borderColor: isThisSpeaking
                  ? colors.primary
                  : isDarkMode
                  ? 'rgba(56, 189, 248, 0.25)'
                  : 'rgba(64, 141, 212, 0.2)',
              },
            ]}
            onPress={() => onToggleVoice(item.id, cleanText)}
            activeOpacity={0.7}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessible={true}
            accessibilityRole="button"
            accessibilityState={{ busy: isThisSpeaking }}
            accessibilityLabel={
              isThisSpeaking ? t('chat.stopSpeaking') : t('chat.speakAnswer')
            }
          >
            <Ionicons
              name={isThisSpeaking ? 'stop-circle-outline' : 'volume-medium-outline'}
              size={16}
              color={isThisSpeaking ? primaryFg : colors.primary}
            />
            <Text
              style={[
                styles.speakButtonText,
                {
                  color: isThisSpeaking ? primaryFg : colors.primary,
                  fontSize: getScaledFontSize(12),
                },
              ]}
              allowFontScaling={true}
            >
              {isThisSpeaking ? t('chat.stopSpeaking') : t('chat.listenShort')}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </FadeInView>
  );
});

/**
 * Pełnoekranowy asystent i inteligentny przewodnik turystyczny AI (AIChatScreen).
 * Zaimplementowany jako bezpośredni ekran w stosie nawigacji (Native Stack),
 * co eliminuje migotanie ekranu Explore podczas przechodzenia do mapy lub szczegółów obiektów.
 *
 * Spełnia standardy dostępności cyfrowej WCAG 2.1 AA:
 * - Wymiary pól dotykowych min. 48x48 dp
 * - Pełne opisy dla czytników TalkBack / VoiceOver
 * - Integracja z trybem wysokiego kontrastu oraz powiększonego tekstu.
 *
 * @param {object} navigation - Obiekt nawigacyjny React Navigation
 */
export default function AIChatScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { scale, styles } = useScaledStyles(createStyles);
  const {
    colors,
    highContrast,
    colorBlindMode,
    isDarkMode,
    reduceMotion,
    ttsRate,
    getScaledFontSize,
  } = useAccessibility();
  const { t, language, ttsLocale, translatePlace } = useLanguage();
  const hcBorderColor = colors.highContrastBorder || colors.borderLight;

  const [messages, setMessages] = useState(() => {
    const saved = getChatHistorySync(30);
    if (saved && saved.length > 1) {
      return saved;
    }
    return [
      {
        id: 'init_1',
        sender: 'ai',
        text: t('chat.welcomeMessage'),
      },
    ];
  });
  const lastSentAtRef = useRef(0);
  const chatSessionRef = useRef(0);

  // Jednorazowa migracja starszej historii rozmowy z AsyncStorage (jeśli SQLite jest jeszcze puste)
  useEffect(() => {
    let isMounted = true;
    if (getChatHistorySync(30) !== null) return undefined;

    migrateLegacyKeyIfNeeded(STORAGE_KEYS.AI_CHAT, (raw) => {
      if (!isMounted) return;
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 1) {
          setMessages(parsed.slice(-30));
        }
      } catch (_e) {
        // Cicha obsługa uszkodzonej pamięci lokalnej
      }
    }).catch(() => {});

    return () => {
      isMounted = false;
    };
  }, []);

  // Trwały synchroniczny zapis historii rozmowy w natywnej bazie SQLite
  useEffect(() => {
    saveChatHistory(messages, 30);
  }, [messages]);

  // Aktualizacja wiadomości powitalnej przy dynamicznej zmianie języka
  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === 'init_1') {
        return [{ id: 'init_1', sender: 'ai', text: t('chat.welcomeMessage') }];
      }
      return prev;
    });
  }, [language, t]);

  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(false);
  const [aiMode, setAiMode] = useState(() => getLastAiResponseSource());
  const [userLocation, setUserLocation] = useState(() => getCachedUserLocation());
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState(null);
  const scrollRef = useRef(null);

  // Monitorowanie widoczności klawiatury dla precyzyjnego dopasowania dolnego odstępu paska wprowadzania
  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => setIsKeyboardVisible(true)
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setIsKeyboardVisible(false)
    );

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  // Błyskawiczne pobranie pozycji GPS użytkownika po otwarciu ekranu czatu + zatrzymanie TTS przy wyjściu w tło
  useEffect(() => {
    let isMounted = true;

    resolveFastUserLocation({
      askPermission: true,
      onLocation: (coords) => {
        if (isMounted) setUserLocation(coords);
      },
    });

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') {
        Speech.stop();
        setSpeakingMessageId(null);
      }
    });

    return () => {
      isMounted = false;
      chatSessionRef.current += 1;
      appStateSub?.remove?.();
      Speech.stop();
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      return () => {
        Speech.stop();
        setSpeakingMessageId(null);
      };
    }, [])
  );

  // Przewijanie do dołu przy nadejściu nowej wiadomości lub zmianie stanu ładowania
  useEffect(() => {
    const timer = setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: !reduceMotion });
    }, 120);
    return () => clearTimeout(timer);
  }, [messages.length, loading, reduceMotion]);

  // Zamknięcie ekranu asystenta i zatrzymanie mowy
  const handleClose = useCallback(() => {
    Speech.stop();
    setSpeakingMessageId(null);
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate('Explore');
    }
  }, [navigation]);

  // Rozpoczęcie nowej rozmowy (wyczyszczenie historii konwersacji oraz bazy SQLite)
  const handleClearChat = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    chatSessionRef.current += 1;
    setLoading(false);
    Speech.stop();
    setSpeakingMessageId(null);
    clearChatHistory();
    setMessages([
      {
        id: 'init_1',
        sender: 'ai',
        text: t('chat.welcomeMessage'),
      },
    ]);
  }, [t]);

  // Bezpieczne przejście do szczegółów zabytku
  const handleOpenPlace = useCallback(
    (placeId) => {
      Speech.stop();
      setSpeakingMessageId(null);
      navigation.navigate('CastleDetail', { placeId });
    },
    [navigation]
  );

  // Bezpośrednie przejście do wybranego zabytku na mapie (dla sal dziedziczy obiekt nadrzędny)
  const handleOpenPlaceOnMap = useCallback(
    (placeId) => {
      Speech.stop();
      setSpeakingMessageId(null);
      const resolved = placesService.getPlaceByIdSync(placeId);
      navigation.navigate('Map', {
        initialPlaceId: resolved?.parentPlaceId || placeId,
        routePlaces: null,
        focusTimestamp: Date.now(),
      });
    },
    [navigation]
  );

  // Bezpośrednie otwarcie wyznaczonej trasy na mapie
  const handleOpenRoute = useCallback(
    (placeIds) => {
      Speech.stop();
      setSpeakingMessageId(null);
      navigation.navigate('Map', {
        routePlaces: placeIds,
        initialPlaceId: null,
        focusTimestamp: Date.now(),
      });
    },
    [navigation]
  );

  // Wysłanie zapytania do asystenta AI z limitem długości, oczyszczaniem tagów i ochroną anty-spamową
  const handleSend = async (customPrompt) => {
    const now = Date.now();
    if (loading || now - lastSentAtRef.current < SEND_COOLDOWN_MS) return;

    const text = sanitizeUserPrompt(customPrompt || inputText);
    if (!text) return;

    lastSentAtRef.current = now;
    Speech.stop();
    setSpeakingMessageId(null);

    const userMsg = {
      id: `u_${Date.now()}`,
      sender: 'user',
      text,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputText('');
    setLoading(true);

    const reqSession = chatSessionRef.current;
    const aiAnswer = await sendChatMessage(text, messages, userLocation, language, setAiMode);
    if (reqSession !== chatSessionRef.current) return;

    const aiMsg = {
      id: `ai_${Date.now()}`,
      sender: 'ai',
      text: aiAnswer || t('chat.fallbackError'),
    };

    setMessages((prev) => [...prev, aiMsg]);
    setLoading(false);
  };

  // Przełączanie odsłuchania / zatrzymania odpowiedzi AI syntezatorem mowy
  const toggleVoice = useCallback(
    async (msgId, rawText) => {
      Haptics.selectionAsync().catch(() => {});

      if (speakingMessageId === msgId) {
        await Speech.stop();
        setSpeakingMessageId(null);
        return;
      }

      await Speech.stop();
      if (!rawText) return;

      const normalized = normalizeTextForSpeech(rawText, language);
      const bestVoiceId = await getBestVoiceForLanguage(language);

      setSpeakingMessageId(msgId);

      Speech.speak(normalized, {
        language: ttsLocale || 'pl-PL',
        voice: bestVoiceId || undefined,
        pitch: 0.98,
        rate: ttsRate || 0.9,
        onDone: () => setSpeakingMessageId((curr) => (curr === msgId ? null : curr)),
        onStopped: () => setSpeakingMessageId((curr) => (curr === msgId ? null : curr)),
        onError: () => setSpeakingMessageId((curr) => (curr === msgId ? null : curr)),
      });
    },
    [speakingMessageId, language, ttsLocale, ttsRate]
  );

  const chatKeyExtractor = useCallback((item) => item.id, []);

  const MessageSeparator = useCallback(
    () => <View style={{ height: 12 * scale }} />,
    [scale]
  );

  const chatExtraData = useMemo(
    () => ({
      speakingMessageId,
      highContrast,
      colorBlindMode,
      isDarkMode,
      language,
      scale,
    }),
    [speakingMessageId, highContrast, colorBlindMode, isDarkMode, language, scale]
  );

  const renderMessageItem = useCallback(
    ({ item }) => (
      <ChatMessageBubble
        item={item}
        isThisSpeaking={speakingMessageId === item.id}
        translatePlace={translatePlace}
        onOpenRoute={handleOpenRoute}
        onOpenPlaceOnMap={handleOpenPlaceOnMap}
        onOpenPlace={handleOpenPlace}
        onToggleVoice={toggleVoice}
        t={t}
        colors={colors}
        highContrast={highContrast}
        colorBlindMode={colorBlindMode}
        isDarkMode={isDarkMode}
        hcBorderColor={hcBorderColor}
        getScaledFontSize={getScaledFontSize}
        styles={styles}
      />
    ),
    [
      speakingMessageId,
      translatePlace,
      handleOpenRoute,
      handleOpenPlaceOnMap,
      handleOpenPlace,
      toggleVoice,
      t,
      colors,
      highContrast,
      colorBlindMode,
      isDarkMode,
      hcBorderColor,
      getScaledFontSize,
      styles,
    ]
  );

  const renderLoadingFooter = useCallback(() => {
    if (!loading) return null;
    return (
      <FadeInView duration={150} style={{ paddingTop: 12 * scale }}>
        <View
          style={[
            styles.bubble,
            styles.aiBubble,
            styles.loadingRow,
            { backgroundColor: colors.white, borderColor: colors.borderLight },
          ]}
          accessible={true}
          accessibilityRole="progressbar"
          accessibilityLabel={t('chat.thinking')}
        >
          <ActivityIndicator size="small" color={colors.primary} />
          <Text
            style={[
              styles.loadingText,
              { color: colors.textMuted, fontSize: getScaledFontSize(13) },
            ]}
            allowFontScaling={true}
          >
            {t('chat.thinking')}
          </Text>
        </View>
      </FadeInView>
    );
  }, [loading, scale, styles, colors, t, getScaledFontSize]);

  const quickPrompts = Array.isArray(t('chat.quickPrompts')) ? t('chat.quickPrompts') : [];

  return (
    <SafeAreaView
      style={[styles.safeContainer, { backgroundColor: colors.white }]}
      edges={['top']}
    >
      <KeyboardAvoidingView
        style={[styles.keyboardContainer, { backgroundColor: colors.backgroundLight }]}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
      >
        {/* Nagłówek okna czatu */}
        <View
          style={[
            styles.header,
            { backgroundColor: colors.white, borderBottomColor: colors.borderLight },
            highContrast && { borderBottomWidth: 2, borderBottomColor: hcBorderColor },
          ]}
        >
          <View style={styles.headerTitleBox}>
            <View
              style={[
                styles.iconCircle,
                { backgroundColor: colorBlindMode ? colors.primary : colors.aiAccent || colors.primary },
              ]}
            >
              <Ionicons name="sparkles" size={18} color={colors.onPrimary || '#FFFFFF'} />
            </View>
            <View style={styles.headerTextWrapper}>
              <Text
                style={[
                  styles.title,
                  { color: colors.textDark, fontSize: getScaledFontSize(15) },
                ]}
                numberOfLines={1}
                allowFontScaling={true}
              >
                {t('chat.title')}
              </Text>
              <View style={styles.gpsStatusRow}>
                <Ionicons
                  name={userLocation ? 'location' : 'location-outline'}
                  size={13}
                  color={userLocation ? (colorBlindMode ? '#0284C7' : '#16A34A') : colors.textMuted}
                />
                <Text
                  style={[
                    styles.subtitle,
                    { color: colors.textMuted, fontSize: getScaledFontSize(11) },
                    userLocation && {
                      color: colorBlindMode ? '#0284C7' : '#16A34A',
                      fontWeight: '700',
                    },
                  ]}
                  numberOfLines={1}
                  allowFontScaling={true}
                >
                  {userLocation ? t('chat.gpsActive') : t('chat.subtitle')}
                </Text>
                <View
                  style={[
                    styles.aiModeBadge,
                    {
                      backgroundColor:
                        aiMode === 'offline'
                          ? isDarkMode
                            ? '#422006'
                            : '#FEF3C7'
                          : colorBlindMode
                          ? colors.primaryLight
                          : isDarkMode
                          ? '#052E16'
                          : '#DCFCE7',
                      borderColor:
                        aiMode === 'offline'
                          ? '#D97706'
                          : colorBlindMode
                          ? colors.primary
                          : '#16A34A',
                    },
                    highContrast && {
                      backgroundColor: colors.white,
                      borderColor: hcBorderColor,
                      borderWidth: 1.5,
                    },
                  ]}
                  accessible={true}
                  accessibilityLabel={
                    aiMode === 'offline' ? t('chat.offlineBadge') : t('chat.onlineBadge')
                  }
                >
                  <Ionicons
                    name={aiMode === 'offline' ? 'cloud-offline-outline' : 'cloud-done-outline'}
                    size={11}
                    color={
                      highContrast
                        ? colors.textDark
                        : aiMode === 'offline'
                        ? isDarkMode
                          ? '#FBBF24'
                          : '#B45309'
                        : colorBlindMode
                        ? colors.primaryAccessible
                        : isDarkMode
                        ? '#4ADE80'
                        : '#15803D'
                    }
                  />
                  <Text
                    style={[
                      styles.aiModeBadgeText,
                      {
                        color: highContrast
                          ? colors.textDark
                          : aiMode === 'offline'
                          ? isDarkMode
                            ? '#FBBF24'
                            : '#B45309'
                          : colorBlindMode
                          ? colors.primaryAccessible
                          : isDarkMode
                          ? '#4ADE80'
                          : '#15803D',
                        fontSize: getScaledFontSize(10),
                      },
                    ]}
                    numberOfLines={1}
                    allowFontScaling={true}
                  >
                    {aiMode === 'offline' ? t('chat.offlineBadge') : t('chat.onlineBadge')}
                  </Text>
                </View>
              </View>
            </View>
          </View>

          <View style={styles.headerActions}>
            {/* Przycisk wyczyszczenia czatu i rozpoczęcia nowej rozmowy (min. 48x48 dp) */}
            {messages.length > 1 && (
              <TouchableOpacity
                onPress={handleClearChat}
                style={styles.headerActionBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessible={true}
                accessibilityRole="button"
                accessibilityLabel={t('chat.clearChat')}
              >
                <Ionicons name="refresh-outline" size={22} color={colors.textMuted} />
              </TouchableOpacity>
            )}

            {/* Przycisk zamknięcia min. 48x48 dp */}
            <TouchableOpacity
              onPress={handleClose}
              style={styles.headerActionBtn}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
            >
              <Ionicons name="close" size={26} color={colors.textDark} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Szybkie podpowiedzi pytań wyświetlane na starcie rozmowy (chowają się przy otwartej klawiaturze lub aktywnym dialogu) */}
        {quickPrompts.length > 0 && !isKeyboardVisible && messages.length <= 2 && (
          <FadeInView
            duration={140}
            style={[
              styles.chipsBar,
              { backgroundColor: colors.white, borderBottomColor: colors.borderLight },
            ]}
          >
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipsScroll}
            >
              {quickPrompts.map((item, idx) => (
                <TouchableOpacity
                  key={`sug_${idx}`}
                  style={[
                    styles.chip,
                    { backgroundColor: colors.surfaceMuted, borderColor: colors.borderLight },
                    highContrast && { borderWidth: 2, borderColor: hcBorderColor },
                  ]}
                  onPress={() => handleSend(item)}
                  activeOpacity={0.7}
                  accessible={true}
                  accessibilityRole="button"
                  accessibilityLabel={item}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: colors.textDark, fontSize: getScaledFontSize(13) },
                    ]}
                    allowFontScaling={true}
                  >
                    {item}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </FadeInView>
        )}

        {/* Przewijana lista wiadomości w konwersacji oparta na FlashList */}
        <View style={[styles.messagesList, { backgroundColor: colors.backgroundLight }]}>
          <FlashList
            ref={scrollRef}
            data={messages}
            renderItem={renderMessageItem}
            keyExtractor={chatKeyExtractor}
            getItemType={(item) => item.sender}
            drawDistance={400}
            ItemSeparatorComponent={MessageSeparator}
            ListFooterComponent={renderLoadingFooter}
            extraData={chatExtraData}
            contentContainerStyle={styles.messagesContainer}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
          />
        </View>

        {/* Dolny pasek wprowadzania tekstu dopasowany do klawiatury */}
        <View
          style={[
            styles.inputArea,
            {
              backgroundColor: colors.white,
              borderTopColor: colors.borderLight,
              paddingBottom: isKeyboardVisible ? 10 : Math.max(insets.bottom, 12),
            },
            highContrast && { borderTopWidth: 2, borderTopColor: hcBorderColor },
          ]}
        >
          <TextInput
            style={[
              styles.input,
              {
                backgroundColor: colors.surfaceMuted,
                color: colors.textDark,
                borderColor: colors.borderLight,
                borderWidth: 1,
                fontSize: getScaledFontSize(14),
              },
            ]}
            placeholder={t('chat.placeholder')}
            placeholderTextColor={colors.textMuted}
            value={inputText}
            onChangeText={setInputText}
            maxLength={500}
            onSubmitEditing={() => handleSend()}
            returnKeyType="send"
            allowFontScaling={true}
            accessible={true}
            accessibilityLabel={t('chat.placeholder')}
          />
          <TouchableOpacity
            style={[
              styles.sendBtn,
              {
                backgroundColor:
                  !inputText.trim() || loading
                    ? colors.surfaceMuted
                    : colorBlindMode
                    ? colors.primary
                    : colors.aiAccent || colors.primary,
                borderColor: colors.borderLight,
                borderWidth: !inputText.trim() || loading ? 1 : 0,
              },
              highContrast && { borderWidth: 2, borderColor: hcBorderColor },
            ]}
            onPress={() => handleSend()}
            disabled={!inputText.trim() || loading}
            activeOpacity={0.8}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel={t('chat.send')}
            accessibilityState={{ disabled: !inputText.trim() || loading }}
          >
            <Ionicons
              name="arrow-up"
              size={22}
              color={!inputText.trim() || loading ? colors.textMuted : colors.onPrimary || '#FFFFFF'}
            />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (scale) =>
  StyleSheet.create({
    safeContainer: {
      flex: 1,
    },
    keyboardContainer: {
      flex: 1,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16 * scale,
      paddingVertical: 10 * scale,
      borderBottomWidth: 1,
    },
    headerTitleBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10 * scale,
      flex: 1,
    },
    iconCircle: {
      width: 36 * scale,
      height: 36 * scale,
      borderRadius: 18 * scale,
      justifyContent: 'center',
      alignItems: 'center',
    },
    headerTextWrapper: {
      flex: 1,
    },
    title: {
      fontWeight: '800',
    },
    gpsStatusRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 6 * scale,
      marginTop: 2 * scale,
    },
    subtitle: {
      fontWeight: '500',
      flexShrink: 1,
    },
    aiModeBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4 * scale,
      paddingHorizontal: 7 * scale,
      paddingVertical: 2 * scale,
      borderRadius: 999,
      borderWidth: 1,
    },
    aiModeBadgeText: {
      fontWeight: '700',
    },
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2 * scale,
    },
    headerActionBtn: {
      width: 48 * scale,
      height: 48 * scale,
      minWidth: 48,
      minHeight: 48,
      justifyContent: 'center',
      alignItems: 'center',
    },
    chipsBar: {
      borderBottomWidth: 1,
    },
    chipsScroll: {
      paddingHorizontal: 16 * scale,
      paddingVertical: 10 * scale,
      gap: 8 * scale,
    },
    chip: {
      paddingHorizontal: 14 * scale,
      paddingVertical: 10 * scale,
      minHeight: 44,
      justifyContent: 'center',
      borderRadius: 20 * scale,
      borderWidth: 1,
    },
    chipText: {
      fontWeight: '600',
    },
    messagesList: {
      flex: 1,
    },
    messagesContainer: {
      padding: 16 * scale,
    },
    bubble: {
      maxWidth: '85%',
      padding: 14 * scale,
      borderRadius: 18 * scale,
    },
    userBubble: {
      alignSelf: 'flex-end',
      borderBottomRightRadius: 4 * scale,
    },
    aiBubble: {
      alignSelf: 'flex-start',
      borderBottomLeftRadius: 4 * scale,
      borderWidth: 1,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.05,
      shadowRadius: 2,
      elevation: 1,
    },
    userText: {
      color: '#FFFFFF',
      fontWeight: '500',
    },
    aiText: {
      fontWeight: '400',
    },
    bubbleText: {},
    placeLinkButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderRadius: 12 * scale,
      paddingHorizontal: 12 * scale,
      minHeight: 48,
      marginTop: 10 * scale,
      gap: 8 * scale,
    },
    placeCardRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8 * scale,
      marginTop: 10 * scale,
    },
    placeLinkButtonFlex: {
      flex: 1,
      marginTop: 0,
    },
    placeDetailSmallBtn: {
      width: 48 * scale,
      height: 48 * scale,
      minWidth: 48,
      minHeight: 48,
      borderRadius: 12 * scale,
      borderWidth: 1,
      justifyContent: 'center',
      alignItems: 'center',
    },
    placeLinkLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8 * scale,
      flex: 1,
    },
    placeLinkText: {
      fontWeight: '700',
    },
    routeLinkSubText: {
      marginTop: 2 * scale,
    },
    speakButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6 * scale,
      marginTop: 10 * scale,
      minHeight: 38,
      borderRadius: 19 * scale,
      borderWidth: 1,
      paddingHorizontal: 14 * scale,
      alignSelf: 'flex-start',
    },
    speakButtonText: {
      fontWeight: '700',
    },
    loadingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8 * scale,
    },
    loadingText: {
      fontStyle: 'italic',
    },
    inputArea: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 14 * scale,
      paddingTop: 10 * scale,
      borderTopWidth: 1,
      gap: 10 * scale,
    },
    input: {
      flex: 1,
      minHeight: 48,
      maxHeight: 90 * scale,
      borderRadius: 24 * scale,
      paddingHorizontal: 16 * scale,
      paddingVertical: 8 * scale,
    },
    sendBtn: {
      width: 48 * scale,
      height: 48 * scale,
      minWidth: 48,
      minHeight: 48,
      borderRadius: 24 * scale,
      justifyContent: 'center',
      alignItems: 'center',
    },
  });
