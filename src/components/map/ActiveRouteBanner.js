// src/components/map/ActiveRouteBanner.js
import React, { memo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useAccessibility } from '../../context/AccessibilityContext';
import { useLanguage } from '../../context/LanguageContext';
import { useScaledStyles } from '../../hooks/useScale';
import { formatDistance } from '../../utils/geo';
import CalmPressable from '../CalmPressable';
import FadeInView from '../FadeInView';

/**
 * Izolowany baner aktywnego szlaku turystycznego na ekranie mapy.
 * Obsługuje kliknięcie w bieżący przystanek, wskaźnik przybycia (<= 40 m), nawigację przód/tył i udostępnianie.
 */
const ActiveRouteBanner = memo(function ActiveRouteBanner({
  activeStopPlace,
  currentStopIndex,
  totalStops,
  activeStopDistance,
  isAtActiveStop,
  onPressStop,
  onPrevStop,
  onNextStop,
  onShareRoute,
  onEndRoute,
}) {
  const { scale, styles } = useScaledStyles(createStyles);
  const { colors, highContrast, colorBlindMode, isDarkMode, getScaledFontSize } =
    useAccessibility();
  const { t } = useLanguage();

  if (!activeStopPlace || totalStops <= 0) return null;

  const hcBorderColor = colors.highContrastBorder || colors.borderLight;
  const activeRouteAccentFg =
    colorBlindMode && !isDarkMode ? '#FFFFFF' : colors.onPrimary || '#FFFFFF';

  return (
    <FadeInView duration={160}>
      <View
        style={[
          styles.activeRouteBanner,
          { backgroundColor: colors.white, borderColor: colors.borderLight },
          highContrast && [styles.highContrastCard, { borderColor: hcBorderColor }],
        ]}
      >
        <CalmPressable
          style={styles.activeRouteInfo}
          targetScale={0.985}
          onPress={onPressStop}
          hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
          accessible={true}
          accessibilityRole="button"
          accessibilityLabel={`${t('map.activeRouteTitle')}. ${t('map.routeStop', {
            current: currentStopIndex + 1,
            total: totalStops,
          })}: ${activeStopPlace.title}${
            isAtActiveStop
              ? `. ${t('map.arrivedBadge')}`
              : activeStopDistance != null
              ? `. ${formatDistance(activeStopDistance)}`
              : ''
          }`}
          accessibilityHint={t('map.openStopDetailHint')}
        >
          <View style={styles.activeRouteBadgeRow}>
            <Ionicons
              name={isAtActiveStop ? 'checkmark-circle' : 'navigate-circle'}
              size={14 * scale}
              color={
                isAtActiveStop
                  ? colorBlindMode
                    ? '#0284C7'
                    : '#16A34A'
                  : colorBlindMode
                  ? '#0284C7'
                  : colors.primary
              }
            />
            <Text
              style={[
                styles.activeRouteStopBadge,
                {
                  color: isAtActiveStop
                    ? colorBlindMode
                      ? '#0284C7'
                      : isDarkMode
                      ? '#4ADE80'
                      : '#15803D'
                    : colorBlindMode
                    ? '#0284C7'
                    : colors.primary,
                  fontSize: getScaledFontSize(11 * scale),
                },
              ]}
              allowFontScaling={true}
              numberOfLines={1}
            >
              {t('map.routeStop', {
                current: currentStopIndex + 1,
                total: totalStops,
              })}
              {activeStopDistance != null && !isAtActiveStop
                ? ` • ${formatDistance(activeStopDistance)}`
                : ''}
            </Text>
            {isAtActiveStop && (
              <View
                style={[
                  styles.arrivedPill,
                  {
                    backgroundColor: colorBlindMode
                      ? colors.primaryLight
                      : isDarkMode
                      ? '#052E16'
                      : '#DCFCE7',
                    borderColor: colorBlindMode ? colors.primary : '#16A34A',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.arrivedPillText,
                    {
                      color: colorBlindMode
                        ? colors.primaryAccessible
                        : isDarkMode
                        ? '#4ADE80'
                        : '#15803D',
                      fontSize: getScaledFontSize(10 * scale),
                    },
                  ]}
                  numberOfLines={1}
                  allowFontScaling={true}
                >
                  {t('map.arrivedBadge')}
                </Text>
              </View>
            )}
          </View>
          <View style={styles.activeRouteTitleRow}>
            <Text
              style={[
                styles.activeRouteTitle,
                { color: colors.textDark, fontSize: getScaledFontSize(14 * scale) },
              ]}
              numberOfLines={1}
              allowFontScaling={true}
            >
              {activeStopPlace.title}
            </Text>
            <Ionicons name="chevron-forward" size={14 * scale} color={colors.textMuted} />
          </View>
        </CalmPressable>

        <View style={styles.activeRouteActions}>
          {totalStops > 1 && (
            <CalmPressable
              style={[styles.activeRoutePrevBtn, { backgroundColor: colors.surfaceMuted }]}
              onPress={onPrevStop}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 4 }}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel={t('map.prevStop')}
            >
              <Ionicons name="arrow-back" size={16 * scale} color={colors.textDark} />
            </CalmPressable>
          )}

          <CalmPressable
            style={[
              styles.activeRouteNextBtn,
              { backgroundColor: colorBlindMode ? '#0284C7' : colors.primary },
            ]}
            onPress={onNextStop}
            hitSlop={{ top: 8, bottom: 8, left: 4, right: 8 }}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel={t('map.nextStop')}
          >
            <Text style={[styles.activeRouteNextText, { color: activeRouteAccentFg }]}>
              {t('map.nextStop')}
            </Text>
            <Ionicons name="arrow-forward" size={14 * scale} color={activeRouteAccentFg} />
          </CalmPressable>

          <CalmPressable
            style={[styles.activeRouteShareBtn, { backgroundColor: colors.surfaceMuted }]}
            onPress={onShareRoute}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel={t('map.shareRoute')}
          >
            <Ionicons name="share-social-outline" size={18 * scale} color={colors.textDark} />
          </CalmPressable>

          <CalmPressable
            style={styles.activeRouteCancelBtn}
            onPress={onEndRoute}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel={t('map.endRoute')}
          >
            <Ionicons name="close-circle-outline" size={24 * scale} color={colors.textMuted} />
          </CalmPressable>
        </View>
      </View>
    </FadeInView>
  );
});

export default ActiveRouteBanner;

const createStyles = (scale) =>
  StyleSheet.create({
    activeRouteBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderRadius: 16 * scale,
      borderWidth: 1,
      paddingHorizontal: 14 * scale,
      paddingVertical: 10 * scale,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.25,
      shadowRadius: 6,
      elevation: 6,
    },
    highContrastCard: {
      borderWidth: 2,
    },
    activeRouteInfo: {
      flex: 1,
      marginRight: 10 * scale,
    },
    activeRouteBadgeRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 4 * scale,
      marginBottom: 2 * scale,
    },
    activeRouteStopBadge: {
      fontWeight: '800',
      letterSpacing: 0.5,
      flexShrink: 1,
    },
    arrivedPill: {
      paddingHorizontal: 6 * scale,
      paddingVertical: 1.5 * scale,
      borderRadius: 999,
      borderWidth: 1,
    },
    arrivedPillText: {
      fontWeight: '800',
    },
    activeRouteTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4 * scale,
    },
    activeRouteTitle: {
      fontWeight: '700',
      flexShrink: 1,
    },
    activeRouteActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6 * scale,
    },
    activeRoutePrevBtn: {
      width: 36 * scale,
      height: 38 * scale,
      minWidth: 36,
      minHeight: 38,
      borderRadius: 12 * scale,
      justifyContent: 'center',
      alignItems: 'center',
    },
    activeRouteNextBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4 * scale,
      paddingHorizontal: 10 * scale,
      paddingVertical: 8 * scale,
      borderRadius: 12 * scale,
      minHeight: 40 * scale,
    },
    activeRouteNextText: {
      color: '#FFFFFF',
      fontWeight: '700',
      fontSize: 12 * scale,
    },
    activeRouteCancelBtn: {
      padding: 4 * scale,
      minWidth: 44 * scale,
      minHeight: 44 * scale,
      justifyContent: 'center',
      alignItems: 'center',
    },
    activeRouteShareBtn: {
      padding: 4 * scale,
      minWidth: 40 * scale,
      minHeight: 40 * scale,
      borderRadius: 20 * scale,
      justifyContent: 'center',
      alignItems: 'center',
    },
  });
