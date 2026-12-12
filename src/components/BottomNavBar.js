// src/components/BottomNavBar.js
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useAccessibility } from '../context/AccessibilityContext';
import { useLanguage } from '../context/LanguageContext';
import { useScaledStyles } from '../hooks/useScale';

/**
 * Wspólny, ujednolicony dolny pasek nawigacyjny (Explore | Map | QRScanner | AIChat).
 * Zapobiega rozrastaniu się stosu nawigacyjnego (używa replace / popToTop między głównymi zakładkami)
 * oraz zapewnia spójną nawigację i potwierdzenie haptyczne w całej aplikacji.
 *
 * Spełnia wytyczne WCAG 2.1 AA (rola tablist/tab, minimalne pole dotykowe >= 48x48 dp).
 *
 * @param {'Explore'|'Map'|'QRScanner'|'AIChat'} activeTab - Aktualnie aktywny ekran główny
 * @param {object} navigation - Obiekt nawigacyjny React Navigation
 */
export default function BottomNavBar({ activeTab, navigation }) {
  const insets = useSafeAreaInsets();
  const { scale, styles } = useScaledStyles(createStyles);
  const { colors, highContrast, colorBlindMode, getScaledFontSize } = useAccessibility();
  const { t } = useLanguage();

  const handleTabPress = (targetScreen) => {
    if (targetScreen === activeTab) return;

    Haptics.selectionAsync().catch(() => {});

    // Asystent AI otwiera się jako modalny ekran z animacją od dołu
    if (targetScreen === 'AIChat') {
      navigation.navigate('AIChat');
      return;
    }

    // Powrót do głównego katalogu bez duplikowania stosu
    if (targetScreen === 'Explore') {
      if (typeof navigation.popTo === 'function') {
        navigation.popTo('Explore');
      } else {
        navigation.navigate('Explore');
      }
      return;
    }

    // Przełączanie między głównymi zakładkami (Map <-> QRScanner) bez mnożenia historii w stosie
    if (activeTab === 'Map' || activeTab === 'QRScanner') {
      navigation.replace(targetScreen);
    } else {
      navigation.navigate(targetScreen);
    }
  };

  const aiAccentColor = colorBlindMode ? colors.primary : (colors.aiAccent || colors.primary);

  const tabs = [
    {
      key: 'Explore',
      label: t('nav.explore'),
      iconActive: 'home',
      iconInactive: 'home-outline',
      activeColor: colors.primary,
    },
    {
      key: 'Map',
      label: t('nav.map'),
      iconActive: 'map',
      iconInactive: 'map-outline',
      activeColor: colors.primary,
    },
    {
      key: 'QRScanner',
      label: t('nav.qr'),
      iconActive: 'qr-code',
      iconInactive: 'qr-code-outline',
      activeColor: colors.primary,
    },
    {
      key: 'AIChat',
      label: t('chat.title'),
      iconActive: 'sparkles',
      iconInactive: 'sparkles-outline',
      activeColor: aiAccentColor,
      alwaysTinted: true,
    },
  ];

  return (
    <View
      style={[
        styles.bottomNav,
        {
          backgroundColor: colors.white,
          borderTopColor: colors.borderLight,
          paddingBottom: Math.max(6 * scale, insets.bottom),
          height: 58 * scale + insets.bottom,
        },
        highContrast && [
          styles.highContrastTopBorder,
          { borderTopColor: colors.highContrastBorder || colors.borderLight },
        ],
      ]}
      accessible={true}
      accessibilityRole="tablist"
    >
      {tabs.map((tab) => {
        const isSelected = activeTab === tab.key;
        const itemColor = isSelected
          ? tab.activeColor
          : tab.alwaysTinted
          ? tab.activeColor
          : colors.textMuted;

        return (
          <TouchableOpacity
            key={tab.key}
            style={styles.navItem}
            activeOpacity={0.7}
            onPress={() => handleTabPress(tab.key)}
            hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
            accessible={true}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected: isSelected }}
          >
            <Ionicons
              name={isSelected || tab.alwaysTinted ? tab.iconActive : tab.iconInactive}
              size={23 * scale}
              color={itemColor}
            />
            <Text
              style={[
                styles.navText,
                {
                  color: itemColor,
                  fontSize: getScaledFontSize(10 * scale),
                  fontWeight: isSelected ? '800' : '600',
                },
              ]}
              numberOfLines={1}
              allowFontScaling={true}
            >
              {tab.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const createStyles = (scale) =>
  StyleSheet.create({
    bottomNav: {
      position: 'absolute',
      bottom: 0,
      left: 0,
      right: 0,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-around',
      borderTopWidth: 1,
      paddingTop: 6 * scale,
      zIndex: 30,
      elevation: 12,
    },
    highContrastTopBorder: {
      borderTopWidth: 2,
    },
    navItem: {
      flex: 1,
      minHeight: 48,
      minWidth: 48,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 2 * scale,
    },
    navText: {
      textAlign: 'center',
    },
  });
