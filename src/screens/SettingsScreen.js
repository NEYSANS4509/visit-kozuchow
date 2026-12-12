// src/screens/SettingsScreen.js
import React, { useState } from 'react';
import { View, Text, StyleSheet, Switch, ScrollView, Pressable, Alert } from 'react-native';
import { Image } from 'expo-image';
import Constants from 'expo-constants';
import * as Haptics from 'expo-haptics';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useAccessibility } from '../context/AccessibilityContext';
import { useFavorites } from '../context/FavoritesContext';
import { useLanguage } from '../context/LanguageContext';
import { useScaledStyles } from '../hooks/useScale';
import { VALID_TTS_RATES, clearAllUserDataSync } from '../services/storageService';
import { clearCachedUserLocation } from '../utils/geo';
import CalmPressable from '../components/CalmPressable';
import LegalModal from '../components/LegalModal';

/**
 * Nazwy języków zapisane w ich własnej formie (endonimy) – nie są tłumaczone,
 * aby użytkownik zawsze rozpoznał swój język niezależnie od aktualnego ustawienia.
 */
const LANGUAGE_OPTIONS = [
  { code: 'pl', native: 'Polski' },
  { code: 'en', native: 'English' },
  { code: 'de', native: 'Deutsch' },
];

const APP_VERSION = Constants.expoConfig?.version ?? '1.0.0';

/**
 * Ekran ustawień aplikacji (SettingsScreen).
 * Stylistyka spójna z ekranem katalogu i kartą zabytku: duży nagłówek, zaokrąglone karty,
 * stonowane etykiety sekcji. Zawiera:
 * 1. Motyw wyglądu (Systemowy / Jasny / Ciemny)
 * 2. Język aplikacji (PL / EN / DE)
 * 3. Ułatwienia dostępu (WCAG 2.1 AA) – cały wiersz przełącza opcję
 * 4. Informacje o aplikacji, wersję oraz dokumenty prawne
 *
 * @param {object} navigation - Obiekt nawigacji React Navigation
 */
export default function SettingsScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { scale, styles } = useScaledStyles(createStyles);
  const { language, setLanguage, t } = useLanguage();
  const {
    themeMode,
    setThemeMode,
    colorBlindMode,
    highContrast,
    largeText,
    reduceMotion,
    ttsRate,
    colors,
    isDarkMode,
    toggleColorBlindMode,
    toggleHighContrast,
    toggleLargeText,
    toggleReduceMotion,
    setTtsRate,
    resetAccessibilitySettings,
    getScaledFontSize,
  } = useAccessibility();

  const { clearFavorites } = useFavorites();
  const [legalVisible, setLegalVisible] = useState(false);

  const tick = () => Haptics.selectionAsync().catch(() => {});

  const handleClearUserData = () => {
    tick();
    Alert.alert(t('settings.clearDataTitle'), t('settings.clearDataConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('settings.clearDataAction'),
        style: 'destructive',
        onPress: () => {
          clearAllUserDataSync();
          clearFavorites();
          clearCachedUserLocation();
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          Alert.alert(t('settings.clearDataDoneTitle'), t('settings.clearDataDoneMsg'));
        },
      },
    ]);
  };

  const themeOptions = [
    { id: 'system', label: t('settings.themeSystem'), icon: 'phone-portrait-outline' },
    { id: 'light', label: t('settings.themeLight'), icon: 'sunny-outline' },
    { id: 'dark', label: t('settings.themeDark'), icon: 'moon-outline' },
  ];

  const a11yOptions = [
    {
      key: 'colorBlind',
      icon: 'color-filter-outline',
      value: colorBlindMode,
      onToggle: toggleColorBlindMode,
    },
    {
      key: 'highContrast',
      icon: 'contrast-outline',
      value: highContrast,
      onToggle: toggleHighContrast,
    },
    {
      key: 'largeText',
      icon: 'text-outline',
      value: largeText,
      onToggle: toggleLargeText,
    },
    {
      key: 'reduceMotion',
      icon: 'pulse-outline',
      value: reduceMotion,
      onToggle: toggleReduceMotion,
    },
  ];

  const hasCustomA11y =
    colorBlindMode || highContrast || largeText || reduceMotion || ttsRate !== 0.9;

  const highContrastOutline = highContrast && {
    borderWidth: 2,
    borderColor: colors.highContrastBorder || colors.borderLight,
  };

  const cardStyle = [
    styles.card,
    { backgroundColor: colors.white, borderColor: colors.borderLight },
    highContrastOutline,
  ];

  const renderSectionLabel = (text) => (
    <Text
      style={[
        styles.sectionLabel,
        { color: colors.textMuted, fontSize: getScaledFontSize(12 * scale) },
      ]}
      accessibilityRole="header"
      allowFontScaling={true}
    >
      {text}
    </Text>
  );

  const divider = <View style={[styles.divider, { backgroundColor: colors.borderLight }]} />;

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.backgroundLight }]}
      edges={['top']}
    >
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: 32 * scale + insets.bottom }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Nagłówek w stylu ekranu katalogu */}
        <View style={styles.header}>
          <CalmPressable
            style={[
              styles.backButton,
              { backgroundColor: colors.white, borderColor: colors.borderLight },
              highContrastOutline,
            ]}
            onPress={() => {
              if (navigation.canGoBack()) {
                navigation.goBack();
              } else {
                navigation.replace('Explore');
              }
            }}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
          >
            <Ionicons name="arrow-back" size={22 * scale} color={colors.textDark} />
          </CalmPressable>

          <Text
            style={[
              styles.headerTitle,
              { color: colors.textDark, fontSize: getScaledFontSize(32 * scale) },
            ]}
            accessibilityRole="header"
            allowFontScaling={true}
          >
            {t('settings.title')}
          </Text>
        </View>

        {/* 1. Motyw */}
        {renderSectionLabel(t('settings.themeSection'))}
        <View style={styles.themeRow} accessibilityRole="radiogroup">
          {themeOptions.map((opt) => {
            const isSelected = themeMode === opt.id;
            return (
              <CalmPressable
                key={opt.id}
                style={[
                  styles.themeTile,
                  {
                    backgroundColor: isSelected ? colors.primaryLight : colors.white,
                    borderColor: isSelected ? colors.primary : colors.borderLight,
                  },
                  isSelected && styles.themeTileSelected,
                  highContrastOutline,
                ]}
                onPress={() => {
                  tick();
                  setThemeMode(opt.id);
                }}
                accessibilityRole="radio"
                accessibilityLabel={opt.label}
                accessibilityState={{ checked: isSelected }}
              >
                <Ionicons
                  name={opt.icon}
                  size={22 * scale}
                  color={isSelected ? colors.primaryAccessible : colors.textSecondary}
                />
                <Text
                  style={[
                    styles.themeTileText,
                    {
                      color: isSelected ? colors.primaryAccessible : colors.textDark,
                      fontSize: getScaledFontSize(13 * scale),
                      fontWeight: isSelected ? '800' : '600',
                    },
                  ]}
                  numberOfLines={1}
                  allowFontScaling={true}
                >
                  {opt.label}
                </Text>
              </CalmPressable>
            );
          })}
        </View>

        {/* 2. Język */}
        {renderSectionLabel(t('settings.languageSection'))}
        <View style={cardStyle} accessibilityRole="radiogroup">
          {LANGUAGE_OPTIONS.map((lang, index) => {
            const isSelected = language === lang.code;
            return (
              <React.Fragment key={lang.code}>
                {index > 0 && divider}
                <Pressable
                  style={({ pressed }) => [
                    styles.row,
                    pressed && { backgroundColor: colors.surfaceMuted },
                  ]}
                  onPress={() => {
                    if (isSelected) return;
                    tick();
                    setLanguage(lang.code);
                  }}
                  accessibilityRole="radio"
                  accessibilityLabel={lang.native}
                  accessibilityState={{ checked: isSelected }}
                >
                  <View
                    style={[
                      styles.codeBadge,
                      {
                        backgroundColor: isSelected ? colors.primary : colors.surfaceMuted,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.codeBadgeText,
                        {
                          color: isSelected
                            ? isDarkMode
                              ? colors.backgroundLight
                              : '#FFFFFF'
                            : colors.textSecondary,
                          fontSize: getScaledFontSize(12 * scale),
                        },
                      ]}
                      allowFontScaling={true}
                    >
                      {lang.code.toUpperCase()}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.rowTitle,
                      styles.rowTitleInline,
                      {
                        color: colors.textDark,
                        fontSize: getScaledFontSize(15 * scale),
                        fontWeight: isSelected ? '700' : '500',
                      },
                    ]}
                    allowFontScaling={true}
                  >
                    {lang.native}
                  </Text>
                  <Ionicons
                    name={isSelected ? 'checkmark-circle' : 'ellipse-outline'}
                    size={22 * scale}
                    color={isSelected ? colors.primaryAccessible : colors.borderMuted}
                  />
                </Pressable>
              </React.Fragment>
            );
          })}
        </View>

        {/* 3. Dostępność */}
        {renderSectionLabel(t('settings.accessibilitySection'))}
        <View style={cardStyle}>
          {a11yOptions.map((opt, index) => (
            <React.Fragment key={opt.key}>
              {index > 0 && divider}
              <Pressable
                style={({ pressed }) => [
                  styles.row,
                  styles.rowTall,
                  pressed && { backgroundColor: colors.surfaceMuted },
                ]}
                onPress={() => {
                  tick();
                  opt.onToggle();
                }}
                accessibilityRole="switch"
                accessibilityLabel={t(`settings.${opt.key}`)}
                accessibilityHint={t(`settings.${opt.key}Desc`)}
                accessibilityState={{ checked: opt.value }}
              >
                <View style={[styles.iconBox, { backgroundColor: colors.surfaceMuted }]}>
                  <Ionicons name={opt.icon} size={18 * scale} color={colors.primaryAccessible} />
                </View>
                <View style={styles.rowTextCol}>
                  <Text
                    style={[
                      styles.rowTitle,
                      { color: colors.textDark, fontSize: getScaledFontSize(15 * scale) },
                    ]}
                    allowFontScaling={true}
                  >
                    {t(`settings.${opt.key}`)}
                  </Text>
                  <Text
                    style={[
                      styles.rowSubtitle,
                      { color: colors.textMuted, fontSize: getScaledFontSize(12 * scale) },
                    ]}
                    allowFontScaling={true}
                  >
                    {t(`settings.${opt.key}Desc`)}
                  </Text>
                </View>
                <Switch
                  value={opt.value}
                  onValueChange={() => {
                    tick();
                    opt.onToggle();
                  }}
                  trackColor={{ false: colors.borderMuted, true: colors.primary }}
                  thumbColor="#FFFFFF"
                  ios_backgroundColor={colors.borderMuted}
                  accessible={false}
                  importantForAccessibility="no-hide-descendants"
                />
              </Pressable>
            </React.Fragment>
          ))}

          {divider}
          <View style={styles.ttsSection}>
            <View style={styles.ttsHeaderRow}>
              <View style={[styles.iconBox, { backgroundColor: colors.surfaceMuted }]}>
                <Ionicons name="speedometer-outline" size={18 * scale} color={colors.primaryAccessible} />
              </View>
              <View style={styles.rowTextCol}>
                <Text
                  style={[
                    styles.rowTitle,
                    { color: colors.textDark, fontSize: getScaledFontSize(15 * scale) },
                  ]}
                  allowFontScaling={true}
                >
                  {t('settings.ttsSpeed')}
                </Text>
                <Text
                  style={[
                    styles.rowSubtitle,
                    { color: colors.textMuted, fontSize: getScaledFontSize(12 * scale) },
                  ]}
                  allowFontScaling={true}
                >
                  {t('settings.ttsSpeedDesc')}
                </Text>
              </View>
            </View>

            <View style={styles.ttsPillsRow} accessibilityRole="radiogroup">
              {VALID_TTS_RATES.map((rate) => {
                const isSelected = ttsRate === rate;
                const label = `${rate === 1 ? '1.0' : rate}x`;
                return (
                  <CalmPressable
                    key={rate}
                    style={[
                      styles.ttsPill,
                      {
                        backgroundColor: isSelected ? colors.primary : colors.surfaceMuted,
                        borderColor: isSelected ? colors.primary : colors.borderLight,
                      },
                      highContrast && {
                        borderWidth: 2,
                        borderColor: isSelected
                          ? colors.primary
                          : colors.highContrastBorder || colors.borderLight,
                      },
                    ]}
                    onPress={() => {
                      if (isSelected) return;
                      tick();
                      setTtsRate(rate);
                    }}
                    accessibilityRole="radio"
                    accessibilityLabel={`${t('settings.ttsSpeed')} ${label}`}
                    accessibilityState={{ checked: isSelected }}
                  >
                    <Text
                      style={[
                        styles.ttsPillText,
                        {
                          color: isSelected
                            ? isDarkMode
                              ? colors.backgroundLight
                              : '#FFFFFF'
                            : colors.textDark,
                          fontSize: getScaledFontSize(13 * scale),
                          fontWeight: isSelected ? '800' : '600',
                        },
                      ]}
                      allowFontScaling={true}
                    >
                      {label}
                    </Text>
                  </CalmPressable>
                );
              })}
            </View>
          </View>
        </View>

        {hasCustomA11y && (
          <CalmPressable
            style={styles.resetButton}
            onPress={() => {
              tick();
              resetAccessibilitySettings();
            }}
            accessibilityRole="button"
            accessibilityLabel={t('settings.resetBtn')}
          >
            <Ionicons name="refresh-outline" size={16 * scale} color={colors.textSecondary} />
            <Text
              style={[
                styles.resetButtonText,
                { color: colors.textSecondary, fontSize: getScaledFontSize(13 * scale) },
              ]}
              allowFontScaling={true}
            >
              {t('settings.resetBtn')}
            </Text>
          </CalmPressable>
        )}

        {/* 4. O aplikacji */}
        {renderSectionLabel(t('settings.infoSection'))}
        <View style={cardStyle}>
          <View style={[styles.row, styles.rowTall]}>
            <Image
              source={require('../../assets/logo.png')}
              style={styles.logo}
              contentFit="contain"
              accessible={false}
            />
            <View style={styles.rowTextCol}>
              <Text
                style={[
                  styles.rowTitle,
                  { color: colors.textDark, fontSize: getScaledFontSize(15 * scale), fontWeight: '700' },
                ]}
                allowFontScaling={true}
              >
                {t('common.appName')}
              </Text>
              <Text
                style={[
                  styles.rowSubtitle,
                  { color: colors.textMuted, fontSize: getScaledFontSize(12 * scale) },
                ]}
                allowFontScaling={true}
              >
                {t('settings.appTagline')}
              </Text>
            </View>
          </View>

          {divider}

          <Pressable
            style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceMuted }]}
            onPress={() => setLegalVisible(true)}
            accessibilityRole="button"
            accessibilityLabel={t('settings.legal')}
          >
            <View style={[styles.iconBox, { backgroundColor: colors.surfaceMuted }]}>
              <Ionicons name="document-text-outline" size={18 * scale} color={colors.primaryAccessible} />
            </View>
            <Text
              style={[
                styles.rowTitle,
                styles.rowTitleInline,
                { color: colors.textDark, fontSize: getScaledFontSize(15 * scale) },
              ]}
              allowFontScaling={true}
            >
              {t('settings.legal')}
            </Text>
            <Ionicons name="chevron-forward" size={18 * scale} color={colors.textMuted} />
          </Pressable>

          {divider}

          <Pressable
            style={({ pressed }) => [
              styles.row,
              styles.rowTall,
              pressed && { backgroundColor: colors.dangerSoft || colors.surfaceMuted },
            ]}
            onPress={handleClearUserData}
            accessibilityRole="button"
            accessibilityLabel={t('settings.clearDataBtn')}
            accessibilityHint={t('settings.clearDataDesc')}
          >
            <View
              style={[
                styles.iconBox,
                { backgroundColor: colors.dangerSoft || colors.surfaceMuted },
              ]}
            >
              <Ionicons name="trash-outline" size={18 * scale} color={colors.danger} />
            </View>
            <View style={styles.rowTextCol}>
              <Text
                style={[
                  styles.rowTitle,
                  { color: colors.dangerText || colors.danger, fontSize: getScaledFontSize(15 * scale) },
                ]}
                allowFontScaling={true}
              >
                {t('settings.clearDataBtn')}
              </Text>
              <Text
                style={[
                  styles.rowSubtitle,
                  { color: colors.textMuted, fontSize: getScaledFontSize(12 * scale) },
                ]}
                allowFontScaling={true}
              >
                {t('settings.clearDataDesc')}
              </Text>
            </View>
          </Pressable>
        </View>

        <Text
          style={[
            styles.versionText,
            { color: colors.textMuted, fontSize: getScaledFontSize(12 * scale) },
          ]}
          allowFontScaling={true}
        >
          {t('settings.version', { version: APP_VERSION })}
        </Text>
      </ScrollView>

      <LegalModal visible={legalVisible} onClose={() => setLegalVisible(false)} />
    </SafeAreaView>
  );
}

const createStyles = (scale) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
    },
    scrollContent: {
      paddingHorizontal: 20 * scale,
    },
    header: {
      paddingTop: 10 * scale,
      paddingBottom: 8 * scale,
      gap: 14 * scale,
    },
    backButton: {
      width: 48 * scale,
      height: 48 * scale,
      minWidth: 48,
      minHeight: 48,
      borderRadius: 24 * scale,
      borderWidth: 1,
      justifyContent: 'center',
      alignItems: 'center',
    },
    headerTitle: {
      fontWeight: '800',
      letterSpacing: -0.5,
    },
    sectionLabel: {
      fontWeight: '700',
      textTransform: 'uppercase',
      letterSpacing: 0.8,
      marginTop: 22 * scale,
      marginBottom: 10 * scale,
      marginLeft: 4 * scale,
    },
    card: {
      borderRadius: 22 * scale,
      borderWidth: 1,
      overflow: 'hidden',
    },
    divider: {
      height: StyleSheet.hairlineWidth,
      marginLeft: 64 * scale,
    },
    themeRow: {
      flexDirection: 'row',
      gap: 10 * scale,
    },
    themeTile: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6 * scale,
      paddingVertical: 14 * scale,
      minHeight: 76 * scale,
      borderRadius: 18 * scale,
      borderWidth: 1,
    },
    themeTileSelected: {
      borderWidth: 1.5,
    },
    themeTileText: {
      textAlign: 'center',
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14 * scale,
      paddingHorizontal: 16 * scale,
      paddingVertical: 12 * scale,
      minHeight: 56,
    },
    rowTall: {
      paddingVertical: 14 * scale,
    },
    rowTextCol: {
      flex: 1,
      gap: 2 * scale,
    },
    rowTitle: {
      fontWeight: '600',
    },
    rowTitleInline: {
      flex: 1,
    },
    rowSubtitle: {
      lineHeight: 17 * scale,
    },
    codeBadge: {
      width: 34 * scale,
      height: 34 * scale,
      borderRadius: 10 * scale,
      justifyContent: 'center',
      alignItems: 'center',
    },
    codeBadgeText: {
      fontWeight: '800',
      letterSpacing: 0.4,
    },
    iconBox: {
      width: 34 * scale,
      height: 34 * scale,
      borderRadius: 10 * scale,
      justifyContent: 'center',
      alignItems: 'center',
    },
    ttsSection: {
      paddingHorizontal: 16 * scale,
      paddingVertical: 14 * scale,
      gap: 12 * scale,
    },
    ttsHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14 * scale,
    },
    ttsPillsRow: {
      flexDirection: 'row',
      gap: 8 * scale,
    },
    ttsPill: {
      flex: 1,
      minHeight: 44,
      borderRadius: 12 * scale,
      borderWidth: 1,
      justifyContent: 'center',
      alignItems: 'center',
    },
    ttsPillText: {
      textAlign: 'center',
    },
    logo: {
      width: 34 * scale,
      height: 34 * scale,
    },
    resetButton: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'center',
      gap: 6 * scale,
      marginTop: 12 * scale,
      paddingHorizontal: 14 * scale,
      minHeight: 44,
    },
    resetButtonText: {
      fontWeight: '600',
    },
    versionText: {
      textAlign: 'center',
      marginTop: 18 * scale,
    },
  });
