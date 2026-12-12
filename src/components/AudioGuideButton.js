// src/components/AudioGuideButton.js
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import * as Haptics from 'expo-haptics';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Animated, {
  Easing,
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withSequence,
  withTiming,
  cancelAnimation,
} from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Speech from 'expo-speech';
import { useAccessibility } from '../context/AccessibilityContext';
import { useLanguage } from '../context/LanguageContext';
import { useScale } from '../hooks/useScale';
import {
  normalizeTextForSpeech,
  splitTextIntoSentences,
  getBestVoiceForLanguage,
} from '../utils/speech';
import CalmPressable from './CalmPressable';

/**
 * Przycisk kapsułowy audioprzewodnika odtwarzający opis obiektu zdanie po zdaniu (expo-speech).
 * Obsługuje pauzę i wznowienie od bieżącego zdania, wskaźnik postępu (np. 2/6),
 * szybki przycisk zatrzymania oraz spokojny puls oddechowy na wątku UI (Reanimated).
 *
 * @param {string} text - Tekst opisu do odczytania
 * @param {object} style - Opcjonalne style kontenera
 */
export default function AudioGuideButton({ text, style }) {
  const { scale } = useScale();
  const { colors, highContrast, isDarkMode, reduceMotion, ttsRate, getScaledFontSize } =
    useAccessibility();
  const { t, ttsLocale, language } = useLanguage();

  const [status, setStatus] = useState('idle'); // 'idle' | 'playing' | 'paused'
  const [currentSentenceIdx, setCurrentSentenceIdx] = useState(0);

  const statusRef = useRef('idle');
  const sentenceIdxRef = useRef(0);
  const sessionRef = useRef(0);
  const pulseSV = useSharedValue(1);

  const sentences = useMemo(() => {
    const cleaned = normalizeTextForSpeech(text, language);
    if (!cleaned) return [];
    const parts = splitTextIntoSentences(cleaned);
    return parts.length > 0 ? parts : [cleaned];
  }, [text, language]);

  const stopAndReset = useCallback(() => {
    sessionRef.current += 1;
    statusRef.current = 'idle';
    sentenceIdxRef.current = 0;
    setStatus('idle');
    setCurrentSentenceIdx(0);
    Speech.stop()?.catch?.(() => {});
  }, []);

  const speakSentenceAt = useCallback(
    async (idx, rateOverride = ttsRate) => {
      if (!sentences.length || idx < 0 || idx >= sentences.length) {
        stopAndReset();
        return;
      }

      const mySession = ++sessionRef.current;
      statusRef.current = 'playing';
      sentenceIdxRef.current = idx;
      setStatus('playing');
      setCurrentSentenceIdx(idx);

      try {
        await Speech.stop();
      } catch (_e) {}

      if (sessionRef.current !== mySession || statusRef.current !== 'playing') {
        return;
      }

      const bestVoiceId = await getBestVoiceForLanguage(language);
      if (sessionRef.current !== mySession || statusRef.current !== 'playing') {
        return;
      }

      Speech.speak(sentences[idx], {
        language: ttsLocale || 'pl-PL',
        voice: bestVoiceId || undefined,
        rate: rateOverride || 0.9,
        pitch: 0.98,
        onDone: () => {
          if (sessionRef.current !== mySession || statusRef.current !== 'playing') return;
          const nextIdx = idx + 1;
          if (nextIdx < sentences.length) {
            speakSentenceAt(nextIdx, rateOverride);
          } else {
            statusRef.current = 'idle';
            sentenceIdxRef.current = 0;
            setStatus('idle');
            setCurrentSentenceIdx(0);
          }
        },
        onStopped: () => {
          // Zignoruj zdarzenia onStopped pochodzące ze starych sesji (pauza / zmiana zdania)
          if (sessionRef.current !== mySession) return;
          statusRef.current = 'paused';
          setStatus('paused');
        },
        onError: () => {
          if (sessionRef.current !== mySession) return;
          statusRef.current = 'idle';
          sentenceIdxRef.current = 0;
          setStatus('idle');
          setCurrentSentenceIdx(0);
        },
      });
    },
    [sentences, language, ttsLocale, ttsRate, stopAndReset]
  );

  // Zatrzymanie narracji przy odmontowaniu, opuszczeniu ekranu (blur), przejściu w tło lub zmianie obiektu / języka
  useEffect(() => {
    return () => {
      stopAndReset();
    };
  }, [text, language, stopAndReset]);

  useFocusEffect(
    useCallback(() => {
      return () => {
        stopAndReset();
      };
    }, [stopAndReset])
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') {
        stopAndReset();
      }
    });
    return () => subscription?.remove?.();
  }, [stopAndReset]);

  // Aktualizacja prędkości w locie, jeśli zmieniono ją podczas aktywnego odtwarzania
  const prevTtsRateRef = useRef(ttsRate);
  useEffect(() => {
    if (prevTtsRateRef.current === ttsRate) return;
    prevTtsRateRef.current = ttsRate;
    if (statusRef.current === 'playing') {
      speakSentenceAt(sentenceIdxRef.current, ttsRate);
    }
  }, [ttsRate, speakSentenceAt]);

  const isPlaying = status === 'playing';
  const isPaused = status === 'paused';

  // Spokojna animacja oddechowa podczas mówienia w wątku UI (wyłączona w trybie Reduce Motion)
  useEffect(() => {
    if (isPlaying && !reduceMotion) {
      pulseSV.value = withRepeat(
        withSequence(
          withTiming(1.04, { duration: 900, easing: Easing.inOut(Easing.ease) }),
          withTiming(1, { duration: 900, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      );
      return () => {
        cancelAnimation(pulseSV);
        pulseSV.value = 1;
      };
    }

    cancelAnimation(pulseSV);
    pulseSV.value = 1;
    return undefined;
  }, [isPlaying, reduceMotion, pulseSV]);

  const pulseAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseSV.value }],
  }));

  const handleTogglePlayPause = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

    if (statusRef.current === 'playing') {
      sessionRef.current += 1;
      statusRef.current = 'paused';
      setStatus('paused');
      Speech.stop()?.catch?.(() => {});
      return;
    }

    if (!sentences.length) return;

    const resumeIdx =
      statusRef.current === 'paused' && sentenceIdxRef.current < sentences.length
        ? sentenceIdxRef.current
        : 0;
    speakSentenceAt(resumeIdx, ttsRate);
  };

  const handleStopPress = () => {
    Haptics.selectionAsync().catch(() => {});
    stopAndReset();
  };

  const pillHeight = Math.max(48, Math.round(44 * scale));
  const activeTextColor = colors.onPrimary || (isDarkMode ? colors.backgroundLight : '#FFFFFF');
  const isActiveState = isPlaying || isPaused;
  const foregroundColor = isPlaying
    ? activeTextColor
    : colors.primaryAccessible;

  const progressSuffix =
    sentences.length > 1 ? ` ${currentSentenceIdx + 1}/${sentences.length}` : '';

  const mainLabel = isPlaying
    ? `${t('detail.pausePill')}${progressSuffix}`
    : isPaused
    ? `${t('detail.resumePill')}${progressSuffix}`
    : t('detail.listenPill');

  const mainA11yLabel = isPlaying
    ? `${t('detail.pauseAudio')}${progressSuffix}`
    : isPaused
    ? `${t('detail.resumeAudio')}${progressSuffix}`
    : t('detail.listenAudio');

  return (
    <View style={[styles.controlsRow, { gap: 8 * scale }, style]}>
      <Animated.View style={pulseAnimatedStyle}>
        <CalmPressable
          onPress={handleTogglePlayPause}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessible={true}
          accessibilityRole="button"
          accessibilityLabel={mainA11yLabel}
          accessibilityHint={t('detail.audioHint')}
          accessibilityState={{ busy: isPlaying }}
          style={[
            styles.pillButton,
            {
              minHeight: pillHeight,
              borderRadius: pillHeight / 2,
              paddingHorizontal: 14 * scale,
              gap: 6 * scale,
              backgroundColor: isPlaying ? colors.primary : colors.primaryLight,
              borderColor: isPlaying || isPaused ? colors.primary : colors.borderLight,
            },
            highContrast && {
              borderWidth: 2,
              borderColor: colors.highContrastBorder || colors.borderLight,
            },
          ]}
        >
          <Ionicons
            name={
              isPlaying
                ? 'pause'
                : isPaused
                ? 'play'
                : 'volume-medium-outline'
            }
            size={18 * scale}
            color={foregroundColor}
          />
          <Text
            style={[
              styles.pillLabel,
              {
                color: foregroundColor,
                fontSize: getScaledFontSize(13 * scale),
              },
            ]}
            numberOfLines={1}
            allowFontScaling={true}
          >
            {mainLabel}
          </Text>
        </CalmPressable>
      </Animated.View>

      {isActiveState && (
        <CalmPressable
          onPress={handleStopPress}
          hitSlop={{ top: 8, bottom: 8, left: 6, right: 8 }}
          accessible={true}
          accessibilityRole="button"
          accessibilityLabel={t('detail.stopAudio')}
          style={[
            styles.stopCircleButton,
            {
              width: pillHeight,
              height: pillHeight,
              borderRadius: pillHeight / 2,
              backgroundColor: colors.surfaceMuted,
              borderColor: colors.borderLight,
            },
            highContrast && {
              borderWidth: 2,
              borderColor: colors.highContrastBorder || colors.borderLight,
            },
          ]}
        >
          <Ionicons name="stop" size={18 * scale} color={colors.textDark} />
        </CalmPressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  pillButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  pillLabel: {
    fontWeight: '700',
  },
  stopCircleButton: {
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
});
