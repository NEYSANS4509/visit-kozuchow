// src/components/map/RoutePlannerModal.js
import React, { useState, useEffect, useMemo, useCallback, memo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { PLACES } from '../../data/places';
import { useAccessibility } from '../../context/AccessibilityContext';
import { useLanguage } from '../../context/LanguageContext';
import { useScaledStyles } from '../../hooks/useScale';
import {
  formatDistance,
  getCachedUserLocation,
  optimizeRouteOrderByGps,
  calculateRouteStats,
} from '../../utils/geo';
import CalmPressable from '../CalmPressable';

/**
 * Struktury gotowych szlaków turystycznych AI (tytuły i opisy pobierane są dynamicznie ze słownika i18n).
 */
const AI_ROUTE_PRESET_DEFS = [
  {
    id: 'preset_1h',
    durationMinutes: 60,
    placeIds: ['place_01', 'place_04', 'place_03', 'place_06'],
  },
  {
    id: 'preset_1_5h',
    durationMinutes: 90,
    placeIds: ['place_01', 'place_04', 'place_05', 'place_03', 'place_09'],
  },
  {
    id: 'preset_2h',
    durationMinutes: 120,
    placeIds: ['place_02', 'place_10', 'place_07', 'place_11'],
  },
  {
    id: 'preset_2_5h',
    durationMinutes: 150,
    placeIds: ['place_01', 'place_04', 'place_06', 'place_08', 'place_12', 'place_07'],
  },
];

/**
 * Memoizowany wiersz przystanku w kreatorze własnej trasy (FlashList).
 */
const RouteStopRow = memo(function RouteStopRow({
  place,
  isChecked,
  orderNum,
  onToggle,
  scale,
  colors,
  highContrast,
  hcBorderColor,
  getScaledFontSize,
  styles,
}) {
  return (
    <TouchableOpacity
      style={[
        styles.placeSelectItem,
        { backgroundColor: colors.white, borderColor: colors.borderLight },
        isChecked && styles.placeSelectItemActive,
        highContrast && [styles.highContrastCard, { borderColor: hcBorderColor }],
      ]}
      onPress={() => onToggle(place.id)}
      activeOpacity={0.7}
      accessible={true}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: isChecked }}
      accessibilityLabel={`${place.title}, ${place.category}`}
    >
      <View
        style={[
          styles.checkboxCircle,
          isChecked && {
            backgroundColor: colors.primary,
            borderColor: colors.primary,
          },
        ]}
      >
        {isChecked && (
          <Text style={[styles.checkboxNumber, { color: colors.onPrimary || '#FFFFFF' }]}>
            {orderNum}
          </Text>
        )}
      </View>

      <View style={styles.placeSelectInfo}>
        <Text
          style={[
            styles.placeSelectTitle,
            { color: colors.textDark, fontSize: getScaledFontSize(14 * scale) },
          ]}
          numberOfLines={1}
          allowFontScaling={true}
        >
          {place.title}
        </Text>
        <Text
          style={[styles.placeSelectCategory, { color: colors.textMuted }]}
          numberOfLines={1}
        >
          {place.category} • {place.location?.address}
        </Text>
      </View>

      <Ionicons
        name={isChecked ? 'checkmark-circle' : 'add-circle-outline'}
        size={24 * scale}
        color={isChecked ? colors.primary : colors.textMuted}
      />
    </TouchableOpacity>
  );
});

/**
 * Memoizowana karta gotowego szlaku turystycznego AI (FlashList).
 */
const PresetRouteCard = memo(function PresetRouteCard({
  preset,
  onApply,
  translatePlace,
  t,
  scale,
  colors,
  isDarkMode,
  highContrast,
  hcBorderColor,
  getScaledFontSize,
  styles,
}) {
  return (
    <CalmPressable
      style={[
        styles.presetCard,
        { backgroundColor: colors.white, borderColor: colors.borderLight },
        highContrast && [styles.highContrastCard, { borderColor: hcBorderColor }],
      ]}
      targetScale={0.985}
      onPress={() => onApply(preset.placeIds)}
      accessible={true}
      accessibilityRole="button"
      accessibilityLabel={`${preset.title}: ${preset.subtitle}`}
    >
      <View style={styles.presetTopRow}>
        <View
          style={[
            styles.presetBadge,
            {
              backgroundColor: isDarkMode ? '#1A2430' : '#EBF3FA',
            },
          ]}
        >
          <Ionicons name="sparkles" size={13 * scale} color={colors.primary} />
          <Text style={[styles.presetBadgeText, { color: colors.primary }]}>{t('chat.title')}</Text>
        </View>
        <Text style={[styles.presetDuration, { color: colors.primary }]}>
          ~{preset.durationMinutes} {t('explore.minutes')}
        </Text>
      </View>

      <Text
        style={[
          styles.presetTitle,
          { color: colors.textDark, fontSize: getScaledFontSize(15 * scale) },
        ]}
        allowFontScaling={true}
      >
        {preset.title}
      </Text>

      <Text style={[styles.presetSubtitle, { color: colors.textMuted }]}>
        {preset.subtitle}
      </Text>

      <View style={styles.presetStopsList}>
        {preset.placeIds.map((pId, idx) => {
          const targetRaw = PLACES.find((item) => item.id === pId);
          const targetP = targetRaw ? translatePlace(targetRaw) : null;
          return (
            <Text
              key={pId}
              style={[styles.presetStopItem, { color: colors.textSecondary }]}
              numberOfLines={1}
            >
              {idx + 1}. {targetP?.title || pId}
            </Text>
          );
        })}
      </View>

      <View style={[styles.presetApplyBtn, { backgroundColor: colors.primaryLight }]}>
        <Text style={[styles.presetApplyText, { color: colors.primary }]}>
          {t('map.loadRoute')}
        </Text>
        <Ionicons name="arrow-forward" size={16 * scale} color={colors.primary} />
      </View>
    </CalmPressable>
  );
});

/**
 * Izolowane okno modalne planowania własnej trasy i wyboru gotowych szlaków AI.
 * Przeniesienie stanu roboczego (draftCustomIds, selectedRouteTab) do osobnego komponentu
 * całkowicie chroni MapScreen przed re-renderami przy zaznaczaniu kolejnych punktów.
 */
const RoutePlannerModal = memo(function RoutePlannerModal({
  visible,
  activeRouteIds,
  userLocation,
  onClose,
  onApplyRoute,
}) {
  const { scale, styles } = useScaledStyles(createStyles);
  const { colors, highContrast, isDarkMode, reduceMotion, getScaledFontSize } =
    useAccessibility();
  const { t, language, translatePlace } = useLanguage();
  const hcBorderColor = colors.highContrastBorder || colors.borderLight;

  const [selectedRouteTab, setSelectedRouteTab] = useState('custom'); // 'custom' | 'presets'
  const [draftCustomIds, setDraftCustomIds] = useState(() =>
    Array.isArray(activeRouteIds) ? activeRouteIds : []
  );

  useEffect(() => {
    if (visible) {
      setDraftCustomIds(Array.isArray(activeRouteIds) ? activeRouteIds : []);
    }
  }, [visible, activeRouteIds]);

  const aiRoutePresets = useMemo(
    () =>
      AI_ROUTE_PRESET_DEFS.map((preset) => ({
        ...preset,
        title: t(`map.presets.${preset.id}.title`),
        subtitle: t(`map.presets.${preset.id}.subtitle`),
      })),
    [t]
  );

  const draftRouteStats = useMemo(
    () => calculateRouteStats(draftCustomIds),
    [draftCustomIds]
  );

  const translatedPlacesList = useMemo(
    () => PLACES.map((rawP) => translatePlace(rawP)),
    [translatePlace]
  );

  const togglePlaceInDraft = useCallback(
    (placeId) => {
      Haptics.selectionAsync().catch(() => {});
      setDraftCustomIds((prev) => {
        const rawNext = prev.includes(placeId)
          ? prev.filter((id) => id !== placeId)
          : [...prev, placeId];
        return optimizeRouteOrderByGps(rawNext, userLocation || getCachedUserLocation());
      });
    },
    [userLocation]
  );

  const handleApplyPresetRoute = useCallback(
    (ids) => {
      onApplyRoute(ids, false);
    },
    [onApplyRoute]
  );

  const modalPlaceKeyExtractor = useCallback((item) => item.id, []);

  const renderRouteStopRow = useCallback(
    ({ item }) => {
      const idx = draftCustomIds.indexOf(item.id);
      const isChecked = idx !== -1;
      return (
        <RouteStopRow
          place={item}
          isChecked={isChecked}
          orderNum={idx + 1}
          onToggle={togglePlaceInDraft}
          scale={scale}
          colors={colors}
          highContrast={highContrast}
          hcBorderColor={hcBorderColor}
          getScaledFontSize={getScaledFontSize}
          styles={styles}
        />
      );
    },
    [
      draftCustomIds,
      togglePlaceInDraft,
      scale,
      colors,
      highContrast,
      hcBorderColor,
      getScaledFontSize,
      styles,
    ]
  );

  const renderPresetCard = useCallback(
    ({ item }) => (
      <PresetRouteCard
        preset={item}
        onApply={handleApplyPresetRoute}
        translatePlace={translatePlace}
        t={t}
        scale={scale}
        colors={colors}
        isDarkMode={isDarkMode}
        highContrast={highContrast}
        hcBorderColor={hcBorderColor}
        getScaledFontSize={getScaledFontSize}
        styles={styles}
      />
    ),
    [
      handleApplyPresetRoute,
      translatePlace,
      t,
      scale,
      colors,
      isDarkMode,
      highContrast,
      hcBorderColor,
      getScaledFontSize,
      styles,
    ]
  );

  const customRouteExtraData = useMemo(
    () => ({ draftCustomIds, highContrast, isDarkMode, scale }),
    [draftCustomIds, highContrast, isDarkMode, scale]
  );

  const presetRouteExtraData = useMemo(
    () => ({ highContrast, isDarkMode, scale, language }),
    [highContrast, isDarkMode, scale, language]
  );

  const customModalHeader = useMemo(
    () => (
      <View>
        <View
          style={[
            styles.routeSummaryCard,
            { backgroundColor: colors.white, borderColor: colors.borderLight },
            highContrast && [styles.highContrastCard, { borderColor: hcBorderColor }],
          ]}
        >
          <View style={styles.routeSummaryRow}>
            <View style={styles.routeStatItem}>
              <Ionicons name="pin" size={16 * scale} color={colors.primary} />
              <Text style={[styles.routeStatVal, { color: colors.textDark }]}>
                {draftCustomIds.length} {t('map.stops')}
              </Text>
            </View>
            <View style={styles.routeStatItem}>
              <Ionicons name="walk" size={16 * scale} color={colors.primary} />
              <Text style={[styles.routeStatVal, { color: colors.textDark }]}>
                ~{formatDistance(draftRouteStats.distanceMeters) || '0 m'}
              </Text>
            </View>
            <View style={styles.routeStatItem}>
              <Ionicons name="time" size={16 * scale} color={colors.primary} />
              <Text style={[styles.routeStatVal, { color: colors.textDark }]}>
                ~{draftRouteStats.estimatedMinutes} {t('explore.minutes')}
              </Text>
            </View>
          </View>
          <Text style={[styles.routeSummaryDesc, { color: colors.textMuted }]}>
            {t('map.selectPlacesDesc')}
          </Text>
          <View style={styles.gpsOptimizeHintRow}>
            <Ionicons name="navigate-circle-outline" size={15 * scale} color={colors.primaryAccessible} />
            <Text style={[styles.gpsOptimizeHintText, { color: colors.primaryAccessible }]}>
              {t('map.autoSortedByGps')}
            </Text>
          </View>
        </View>

        <Text style={[styles.modalSectionTitle, { color: colors.textDark }]}>
          {t('map.selectPlacesTitle')}
        </Text>
      </View>
    ),
    [
      styles,
      colors,
      highContrast,
      hcBorderColor,
      scale,
      draftCustomIds.length,
      draftRouteStats.distanceMeters,
      draftRouteStats.estimatedMinutes,
      t,
    ]
  );

  const presetsModalHeader = useMemo(
    () => (
      <Text style={[styles.modalSectionTitle, { color: colors.textDark }]}>
        {t('map.aiPresetsTitle')}
      </Text>
    ),
    [styles.modalSectionTitle, colors.textDark, t]
  );

  return (
    <Modal
      visible={visible}
      animationType={reduceMotion ? 'none' : 'slide'}
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView
        style={[styles.modalContainer, { backgroundColor: colors.backgroundLight }]}
        edges={['top', 'bottom']}
      >
        <View
          style={[
            styles.modalHeader,
            { backgroundColor: colors.white, borderBottomColor: colors.borderLight },
          ]}
        >
          <View style={styles.modalHeaderTitleBox}>
            <Ionicons name="trail-sign" size={22 * scale} color={colors.primary} />
            <Text
              style={[
                styles.modalHeaderTitle,
                { color: colors.textDark, fontSize: getScaledFontSize(18 * scale) },
              ]}
              allowFontScaling={true}
            >
              {t('map.openRoutePlanner')}
            </Text>
          </View>
          <CalmPressable
            onPress={onClose}
            style={styles.modalCloseBtn}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
          >
            <Ionicons name="close" size={26 * scale} color={colors.textDark} />
          </CalmPressable>
        </View>

        <View
          style={[
            styles.modalTabsBar,
            { backgroundColor: colors.white, borderBottomColor: colors.borderLight },
          ]}
        >
          <TouchableOpacity
            style={[
              styles.modalTab,
              selectedRouteTab === 'custom' && [
                styles.modalTabActive,
                { borderColor: colors.primary },
              ],
            ]}
            onPress={() => setSelectedRouteTab('custom')}
            accessible={true}
            accessibilityRole="tab"
            accessibilityState={{ selected: selectedRouteTab === 'custom' }}
          >
            <Text
              style={[
                styles.modalTabText,
                {
                  color: selectedRouteTab === 'custom' ? colors.primary : colors.textMuted,
                  fontSize: getScaledFontSize(13 * scale),
                },
              ]}
              allowFontScaling={true}
            >
              {t('map.customRouteTab')} ({draftCustomIds.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.modalTab,
              selectedRouteTab === 'presets' && [
                styles.modalTabActive,
                { borderColor: colors.primary },
              ],
            ]}
            onPress={() => setSelectedRouteTab('presets')}
            accessible={true}
            accessibilityRole="tab"
            accessibilityState={{ selected: selectedRouteTab === 'presets' }}
          >
            <Text
              style={[
                styles.modalTabText,
                {
                  color: selectedRouteTab === 'presets' ? colors.primary : colors.textMuted,
                  fontSize: getScaledFontSize(13 * scale),
                },
              ]}
              allowFontScaling={true}
            >
              {t('map.aiRoutesTab')}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={{ flex: 1 }}>
          {selectedRouteTab === 'custom' ? (
            <FlashList
              key="modal_custom_flashlist"
              data={translatedPlacesList}
              renderItem={renderRouteStopRow}
              keyExtractor={modalPlaceKeyExtractor}
              ListHeaderComponent={customModalHeader}
              extraData={customRouteExtraData}
              contentContainerStyle={styles.modalScrollContent}
            />
          ) : (
            <FlashList
              key="modal_presets_flashlist"
              data={aiRoutePresets}
              renderItem={renderPresetCard}
              keyExtractor={modalPlaceKeyExtractor}
              ListHeaderComponent={presetsModalHeader}
              extraData={presetRouteExtraData}
              contentContainerStyle={styles.modalScrollContent}
            />
          )}
        </View>

        {selectedRouteTab === 'custom' && (
          <View
            style={[
              styles.modalBottomBar,
              { backgroundColor: colors.white, borderTopColor: colors.borderLight },
            ]}
          >
            <CalmPressable
              style={[
                styles.applyRouteButton,
                { backgroundColor: colors.primary },
                draftCustomIds.length === 0 && styles.applyRouteButtonDisabled,
                highContrast && [styles.highContrastActionButton, { borderColor: hcBorderColor }],
              ]}
              disabled={draftCustomIds.length === 0}
              onPress={() => onApplyRoute(draftCustomIds, true)}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel={t('map.applyRoute')}
              accessibilityState={{ disabled: draftCustomIds.length === 0 }}
            >
              <Ionicons name="map-outline" size={20 * scale} color={colors.onPrimary || '#FFFFFF'} />
              <Text
                style={[
                  styles.applyRouteButtonText,
                  { color: colors.onPrimary || '#FFFFFF', fontSize: getScaledFontSize(15 * scale) },
                ]}
                allowFontScaling={true}
              >
                {t('map.applyRoute')} ({draftCustomIds.length} {t('map.routePts')})
              </Text>
            </CalmPressable>
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
});

export default RoutePlannerModal;

const createStyles = (scale) =>
  StyleSheet.create({
    highContrastCard: {
      borderWidth: 2,
    },
    modalContainer: {
      flex: 1,
    },
    modalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16 * scale,
      paddingVertical: 12 * scale,
      borderBottomWidth: StyleSheet.hairlineWidth,
    },
    modalHeaderTitleBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8 * scale,
    },
    modalHeaderTitle: {
      fontWeight: '700',
    },
    modalCloseBtn: {
      minWidth: 48 * scale,
      minHeight: 48 * scale,
      justifyContent: 'center',
      alignItems: 'center',
    },
    modalTabsBar: {
      flexDirection: 'row',
      borderBottomWidth: StyleSheet.hairlineWidth,
    },
    modalTab: {
      flex: 1,
      paddingVertical: 12 * scale,
      alignItems: 'center',
      borderBottomWidth: 2,
      borderBottomColor: 'transparent',
      minHeight: 48 * scale,
      justifyContent: 'center',
    },
    modalTabActive: {},
    modalTabText: {
      fontWeight: '700',
    },
    modalScrollContent: {
      padding: 16 * scale,
      paddingBottom: 40 * scale,
    },
    routeSummaryCard: {
      borderRadius: 16 * scale,
      borderWidth: 1,
      padding: 14 * scale,
      marginBottom: 16 * scale,
    },
    routeSummaryRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginBottom: 8 * scale,
    },
    routeStatItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4 * scale,
    },
    routeStatVal: {
      fontWeight: '700',
      fontSize: 12 * scale,
    },
    routeSummaryDesc: {
      fontSize: 12 * scale,
      lineHeight: 18 * scale,
    },
    gpsOptimizeHintRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6 * scale,
      marginTop: 8 * scale,
      paddingTop: 8 * scale,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: 'rgba(148, 163, 184, 0.35)',
    },
    gpsOptimizeHintText: {
      flex: 1,
      fontSize: 11 * scale,
      fontWeight: '700',
      lineHeight: 16 * scale,
    },
    modalSectionTitle: {
      fontWeight: '700',
      fontSize: 15 * scale,
      marginBottom: 12 * scale,
    },
    placeSelectItem: {
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: 14 * scale,
      borderWidth: 1,
      padding: 12 * scale,
      marginBottom: 8 * scale,
      minHeight: 64 * scale,
    },
    placeSelectItemActive: {
      borderWidth: 1.5,
      borderColor: '#38BDF8',
    },
    checkboxCircle: {
      width: 24 * scale,
      height: 24 * scale,
      borderRadius: 12 * scale,
      borderWidth: 1.5,
      borderColor: '#94A3B8',
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 12 * scale,
    },
    checkboxNumber: {
      color: '#FFFFFF',
      fontSize: 11 * scale,
      fontWeight: '800',
    },
    placeSelectInfo: {
      flex: 1,
      marginRight: 8 * scale,
    },
    placeSelectTitle: {
      fontWeight: '600',
      marginBottom: 2 * scale,
    },
    placeSelectCategory: {
      fontSize: 12 * scale,
    },
    modalBottomBar: {
      paddingHorizontal: 16 * scale,
      paddingVertical: 12 * scale,
      borderTopWidth: StyleSheet.hairlineWidth,
    },
    applyRouteButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8 * scale,
      borderRadius: 16 * scale,
      minHeight: 52 * scale,
    },
    applyRouteButtonDisabled: {
      opacity: 0.5,
    },
    applyRouteButtonText: {
      color: '#FFFFFF',
      fontWeight: '700',
    },
    highContrastActionButton: {
      borderWidth: 2,
    },
    presetCard: {
      borderRadius: 16 * scale,
      borderWidth: 1,
      padding: 16 * scale,
      marginBottom: 14 * scale,
    },
    presetTopRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 6 * scale,
    },
    presetBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4 * scale,
      backgroundColor: '#EBF3FA',
      paddingHorizontal: 8 * scale,
      paddingVertical: 3 * scale,
      borderRadius: 8 * scale,
    },
    presetBadgeText: {
      color: '#408DD4',
      fontWeight: '700',
      fontSize: 11 * scale,
    },
    presetDuration: {
      fontWeight: '800',
      fontSize: 13 * scale,
    },
    presetTitle: {
      fontWeight: '700',
      marginBottom: 4 * scale,
    },
    presetSubtitle: {
      fontSize: 12 * scale,
      marginBottom: 10 * scale,
    },
    presetStopsList: {
      marginBottom: 12 * scale,
      gap: 2 * scale,
    },
    presetStopItem: {
      fontSize: 12 * scale,
    },
    presetApplyBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 12 * scale,
      paddingVertical: 10 * scale,
      borderRadius: 12 * scale,
      minHeight: 44 * scale,
    },
    presetApplyText: {
      fontWeight: '700',
      fontSize: 13 * scale,
    },
  });
