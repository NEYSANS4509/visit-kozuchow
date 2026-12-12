// src/components/LegalModal.js
import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useAccessibility } from '../context/AccessibilityContext';
import { useLanguage } from '../context/LanguageContext';
import { useScaledStyles } from '../hooks/useScale';

/**
 * Wielojęzyczny modal wyświetlający informacje prawne: Politykę Prywatności (RODO / GDPR) oraz Regulamin.
 * Obsługuje języki PL / EN / DE, skalowanie tekstu, wysoki kontrast (jasny i ciemny) oraz redukcję ruchu.
 *
 * @param {boolean} visible - Czy okno modalne jest widoczne
 * @param {Function} onClose - Funkcja zwrotna zamykająca okno modalne
 * @param {'privacy'|'terms'} initialTab - Domyślnie aktywna zakładka
 */
export default function LegalModal({ visible, onClose, initialTab = 'privacy' }) {
  const [tab, setTab] = useState(initialTab);
  const { scale, styles } = useScaledStyles(createStyles);
  const { colors, highContrast, reduceMotion, getScaledFontSize } = useAccessibility();
  const { t } = useLanguage();

  useEffect(() => {
    if (visible) {
      setTab(initialTab);
    }
  }, [visible, initialTab]);

  const hcBorderColor = colors.highContrastBorder || colors.borderLight;

  const paragraphStyle = [
    styles.paragraph,
    {
      color: colors.textSecondary,
      fontSize: getScaledFontSize(14 * scale),
      lineHeight: getScaledFontSize(22 * scale),
    },
  ];

  const headingStyle = [
    styles.heading,
    { color: colors.textDark, fontSize: getScaledFontSize(16 * scale) },
  ];

  return (
    <Modal
      visible={visible}
      animationType={reduceMotion ? 'none' : 'slide'}
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={[styles.container, { backgroundColor: colors.white }]}>
        <View
          style={[
            styles.header,
            { borderBottomColor: colors.borderLight },
            highContrast && { borderBottomWidth: 2, borderBottomColor: hcBorderColor },
          ]}
        >
          <View
            style={[styles.tabButtons, { backgroundColor: colors.surfaceMuted }]}
            accessible={true}
            accessibilityRole="tablist"
          >
            <TouchableOpacity
              style={[
                styles.tabBtn,
                tab === 'privacy' && [styles.tabBtnActive, { backgroundColor: colors.white }],
                highContrast &&
                  tab === 'privacy' && { borderWidth: 2, borderColor: hcBorderColor },
              ]}
              onPress={() => setTab('privacy')}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessible={true}
              accessibilityRole="tab"
              accessibilityLabel={t('legal.privacyTab')}
              accessibilityState={{ selected: tab === 'privacy' }}
            >
              <Text
                style={[
                  styles.tabText,
                  {
                    color: tab === 'privacy' ? colors.primaryAccessible : colors.textMuted,
                    fontSize: getScaledFontSize(13 * scale),
                    fontWeight: tab === 'privacy' ? '700' : '500',
                  },
                ]}
                allowFontScaling={true}
              >
                {t('legal.privacyTab')}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.tabBtn,
                tab === 'terms' && [styles.tabBtnActive, { backgroundColor: colors.white }],
                highContrast &&
                  tab === 'terms' && { borderWidth: 2, borderColor: hcBorderColor },
              ]}
              onPress={() => setTab('terms')}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessible={true}
              accessibilityRole="tab"
              accessibilityLabel={t('legal.termsTab')}
              accessibilityState={{ selected: tab === 'terms' }}
            >
              <Text
                style={[
                  styles.tabText,
                  {
                    color: tab === 'terms' ? colors.primaryAccessible : colors.textMuted,
                    fontSize: getScaledFontSize(13 * scale),
                    fontWeight: tab === 'terms' ? '700' : '500',
                  },
                ]}
                allowFontScaling={true}
              >
                {t('legal.termsTab')}
              </Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            onPress={onClose}
            style={styles.closeBtn}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel={t('legal.closeLabel')}
          >
            <Ionicons name="close" size={26 * scale} color={colors.textDark} />
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.content} contentContainerStyle={styles.scrollContent}>
          {tab === 'privacy' ? (
            <View>
              <Text
                style={[
                  styles.title,
                  { color: colors.textDark, fontSize: getScaledFontSize(22 * scale) },
                ]}
                accessibilityRole="header"
                allowFontScaling={true}
              >
                {t('legal.privacyTitle')}
              </Text>
              <Text
                style={[
                  styles.date,
                  { color: colors.textMuted, fontSize: getScaledFontSize(12 * scale) },
                ]}
                allowFontScaling={true}
              >
                {t('legal.privacyUpdated')}
              </Text>

              <Text style={headingStyle} accessibilityRole="header" allowFontScaling={true}>
                {t('legal.p1Title')}
              </Text>
              <Text style={paragraphStyle} allowFontScaling={true}>
                {t('legal.p1Body')}
              </Text>

              <Text style={headingStyle} accessibilityRole="header" allowFontScaling={true}>
                {t('legal.p2Title')}
              </Text>
              <Text style={paragraphStyle} allowFontScaling={true}>
                • <Text style={[styles.bold, { color: colors.textDark }]}>{t('legal.p2CameraLabel')}</Text>{' '}
                {t('legal.p2CameraBody')}
              </Text>
              <Text style={paragraphStyle} allowFontScaling={true}>
                • <Text style={[styles.bold, { color: colors.textDark }]}>{t('legal.p2GpsLabel')}</Text>{' '}
                {t('legal.p2GpsBody')}
              </Text>

              <Text style={headingStyle} accessibilityRole="header" allowFontScaling={true}>
                {t('legal.p3Title')}
              </Text>
              <Text style={paragraphStyle} allowFontScaling={true}>
                {t('legal.p3Body')}
              </Text>

              <Text style={headingStyle} accessibilityRole="header" allowFontScaling={true}>
                {t('legal.p4Title')}
              </Text>
              <Text style={paragraphStyle} allowFontScaling={true}>
                {t('legal.p4Body')}
              </Text>
            </View>
          ) : (
            <View>
              <Text
                style={[
                  styles.title,
                  { color: colors.textDark, fontSize: getScaledFontSize(22 * scale) },
                ]}
                accessibilityRole="header"
                allowFontScaling={true}
              >
                {t('legal.termsTitle')}
              </Text>
              <Text
                style={[
                  styles.date,
                  { color: colors.textMuted, fontSize: getScaledFontSize(12 * scale) },
                ]}
                allowFontScaling={true}
              >
                {t('legal.termsVersion')}
              </Text>

              <Text style={headingStyle} accessibilityRole="header" allowFontScaling={true}>
                {t('legal.t1Title')}
              </Text>
              <Text style={paragraphStyle} allowFontScaling={true}>
                {t('legal.t1Body1')}
              </Text>
              <Text style={paragraphStyle} allowFontScaling={true}>
                {t('legal.t1Body2')}
              </Text>

              <Text style={headingStyle} accessibilityRole="header" allowFontScaling={true}>
                {t('legal.t2Title')}
              </Text>
              <Text style={paragraphStyle} allowFontScaling={true}>
                {t('legal.t2Body1')}
              </Text>
              <Text style={paragraphStyle} allowFontScaling={true}>
                {t('legal.t2Body2')}
              </Text>

              <Text style={headingStyle} accessibilityRole="header" allowFontScaling={true}>
                {t('legal.t3Title')}
              </Text>
              <Text style={paragraphStyle} allowFontScaling={true}>
                {t('legal.t3Body')}
              </Text>
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const createStyles = (scale) =>
  StyleSheet.create({
    container: {
      flex: 1,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16 * scale,
      paddingVertical: 12 * scale,
      borderBottomWidth: 1,
    },
    tabButtons: {
      flexDirection: 'row',
      borderRadius: 14 * scale,
      padding: 3 * scale,
    },
    tabBtn: {
      paddingHorizontal: 14 * scale,
      paddingVertical: 10 * scale,
      borderRadius: 11 * scale,
      minHeight: 44,
      justifyContent: 'center',
      alignItems: 'center',
    },
    tabBtnActive: {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.1,
      shadowRadius: 2,
      elevation: 2,
    },
    tabText: {},
    closeBtn: {
      minWidth: 48,
      minHeight: 48,
      justifyContent: 'center',
      alignItems: 'center',
    },
    content: {
      flex: 1,
    },
    scrollContent: {
      padding: 20 * scale,
      paddingBottom: 40 * scale,
    },
    title: {
      fontWeight: '700',
      marginBottom: 6 * scale,
      fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
    },
    date: {
      marginBottom: 16 * scale,
    },
    heading: {
      fontWeight: '700',
      marginTop: 14 * scale,
      marginBottom: 6 * scale,
    },
    paragraph: {
      marginBottom: 8 * scale,
    },
    bold: {
      fontWeight: '700',
    },
  });
