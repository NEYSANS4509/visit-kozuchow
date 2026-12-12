// src/screens/ExploreScreen.js
import React, { useState, useMemo, useCallback, useEffect, memo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Platform,
} from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import MapView, { Marker, PROVIDER_DEFAULT } from 'react-native-maps';
import { PLACES } from '../data/places';
import { useAccessibility } from '../context/AccessibilityContext';
import { useLanguage } from '../context/LanguageContext';
import { useScaledStyles } from '../hooks/useScale';
import { getImageSource } from '../utils/imageSource';
import {
  getDistanceMeters,
  formatDistance,
  getCategoryIconName,
  getCachedUserLocation,
  resolveFastUserLocation,
  optimizeRouteOrderByGps,
} from '../utils/geo';
import CalmPressable from '../components/CalmPressable';
import FadeInView from '../components/FadeInView';
import BottomNavBar from '../components/BottomNavBar';
import { useFavorites } from '../context/FavoritesContext';

/**
 * Domyślny wycinek mapy wycentrowany na historyczne centrum Kożuchowa.
 */
const KOZUCHOW_REGION = {
  latitude: 51.7464,
  longitude: 15.5955,
  latitudeDelta: 0.009,
  longitudeDelta: 0.009,
};

/**
 * Definicje filtrów kategorii w katalogu głównym (zgodne z kanonicznym categoryId).
 */
const CATEGORY_FILTERS = [
  { id: 'all', icon: 'apps-outline', i18nKey: 'explore.categories.all' },
  { id: 'favorites', icon: 'bookmark-outline', i18nKey: 'explore.favorites' },
  { id: 'monuments', icon: 'business-outline', i18nKey: 'explore.categories.monuments' },
  { id: 'architecture', icon: 'library-outline', i18nKey: 'explore.categories.architecture' },
  { id: 'memorials', icon: 'flower-outline', i18nKey: 'explore.categories.memorials' },
  { id: 'nature', icon: 'leaf-outline', i18nKey: 'explore.categories.nature' },
];

/**
 * Zoptymalizowany komponent pojedynczej karty zabytku (React.memo).
 * Wykorzystuje natywne buforowanie pamięci i dysku (expo-image) oraz prezentuje
 * żywy dystans GPS, szacowany czas zwiedzania i dostępność architektoniczną.
 */
const PlaceCardItem = memo(function PlaceCardItem({
  item,
  distanceText,
  minutesLabel,
  wheelchairLabel,
  openCardHint,
  favoriteA11yLabel,
  onPress,
  isFav,
  onToggleFavorite,
  scale,
  colors,
  highContrast,
  colorBlindMode,
  getScaledFontSize,
  styles,
}) {
  const hcBorderColor = colors.highContrastBorder || colors.borderLight;

  return (
    <CalmPressable
      style={[
        styles.placeCard,
        { backgroundColor: colors.white, borderColor: colors.borderLight },
        highContrast && [styles.highContrastCard, { borderColor: hcBorderColor }],
      ]}
      onPress={() => onPress(item.id)}
      accessible={true}
      accessibilityRole="button"
      accessibilityLabel={`${item.title}, ${item.category}, ${item.location?.address || 'Kożuchów'}${
        distanceText ? `, ${distanceText}` : ''
      }${item.isWheelchairAccessible ? `, ${wheelchairLabel}` : ''}.`}
      accessibilityHint={openCardHint}
    >
      <View style={styles.cardImageWrapper}>
        <Image
          source={getImageSource(item.imageUri)}
          style={styles.cardImage}
          contentFit="cover"
          transition={200}
          cachePolicy="memory-disk"
          accessible={true}
          accessibilityRole="image"
          accessibilityLabel={item.title}
        />

        {/* Górny lewy znacznik czasu zwiedzania i dostępności */}
        {item.visitDurationMin ? (
          <View style={styles.cardDurationBadge} pointerEvents="none">
            <Ionicons name="time-outline" size={11 * scale} color="#FFFFFF" />
            <Text
              style={[
                styles.cardOverlayBadgeText,
                { fontSize: getScaledFontSize(10 * scale) },
              ]}
              allowFontScaling={true}
            >
              {item.visitDurationMin} {minutesLabel}
            </Text>
            {item.isWheelchairAccessible && (
              <Ionicons
                name="accessibility"
                size={11 * scale}
                color="#38BDF8"
                style={{ marginLeft: 2 * scale }}
              />
            )}
          </View>
        ) : null}

        {/* Dolny lewy znacznik odległości GPS w czasie rzeczywistym */}
        {distanceText ? (
          <View style={styles.cardDistanceBadge} pointerEvents="none">
            <Ionicons name="navigate" size={10 * scale} color="#38BDF8" />
            <Text
              style={[
                styles.cardOverlayBadgeText,
                { fontSize: getScaledFontSize(10 * scale) },
              ]}
              allowFontScaling={true}
            >
              {distanceText}
            </Text>
          </View>
        ) : null}

        {/* Przycisk dodawania/usuwania z ulubionych */}
        <CalmPressable
          style={[
            styles.cardBookmark,
            isFav && {
              backgroundColor: colorBlindMode ? '#0284C7' : '#D97706',
            },
            highContrast && [styles.highContrastSmallBorder, { borderColor: hcBorderColor }],
          ]}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          onPress={() => onToggleFavorite(item.id)}
          accessible={true}
          accessibilityRole="button"
          accessibilityLabel={favoriteA11yLabel}
          accessibilityState={{ selected: isFav }}
        >
          <Ionicons
            name={isFav ? 'bookmark' : 'bookmark-outline'}
            size={16 * scale}
            color="#FFFFFF"
          />
        </CalmPressable>
      </View>

      <View style={styles.cardContent}>
        <Text
          style={[
            styles.cardCategoryLabel,
            { color: colors.primaryAccessible, fontSize: getScaledFontSize(10 * scale) },
          ]}
          numberOfLines={1}
          allowFontScaling={true}
        >
          {item.category}
        </Text>
        <Text
          style={[
            styles.cardTitle,
            { color: colors.textDark, fontSize: getScaledFontSize(15 * scale) },
          ]}
          numberOfLines={2}
          allowFontScaling={true}
        >
          {item.title}
        </Text>
        <Text
          style={[
            styles.cardSubtitle,
            { color: colors.textMuted, fontSize: getScaledFontSize(12 * scale) },
          ]}
          numberOfLines={1}
          allowFontScaling={true}
        >
          {item.location?.address}
        </Text>
      </View>
    </CalmPressable>
  );
});

/**
 * Kompaktowa karta wiersza dla widoku listy pionowej w katalogu głównym.
 */
const PlaceListRowItem = memo(function PlaceListRowItem({
  item,
  distanceText,
  minutesLabel,
  openCardHint,
  favoriteA11yLabel,
  onPress,
  isFav,
  onToggleFavorite,
  scale,
  colors,
  highContrast,
  colorBlindMode,
  getScaledFontSize,
  styles,
}) {
  const hcBorderColor = colors.highContrastBorder || colors.borderLight;

  return (
    <CalmPressable
      style={[
        styles.listRowCard,
        { backgroundColor: colors.white, borderColor: colors.borderLight },
        highContrast && [styles.highContrastCard, { borderColor: hcBorderColor }],
      ]}
      targetScale={0.985}
      onPress={() => onPress(item.id)}
      accessible={true}
      accessibilityRole="button"
      accessibilityLabel={`${item.title}, ${item.category}, ${item.location?.address || 'Kożuchów'}${
        distanceText ? `, ${distanceText}` : ''
      }.`}
      accessibilityHint={openCardHint}
    >
      <Image
        source={getImageSource(item.imageUri)}
        style={styles.listRowImage}
        contentFit="cover"
        transition={200}
        cachePolicy="memory-disk"
        accessible={true}
        accessibilityRole="image"
        accessibilityLabel={item.title}
      />

      <View style={styles.listRowBody}>
        <Text
          style={[
            styles.cardCategoryLabel,
            { color: colors.primaryAccessible, fontSize: getScaledFontSize(10 * scale) },
          ]}
          numberOfLines={1}
          allowFontScaling={true}
        >
          {item.category}
        </Text>
        <Text
          style={[
            styles.listRowTitle,
            { color: colors.textDark, fontSize: getScaledFontSize(15 * scale) },
          ]}
          numberOfLines={2}
          allowFontScaling={true}
        >
          {item.title}
        </Text>
        <View style={styles.listRowMeta}>
          <Text
            style={[
              styles.cardSubtitle,
              { color: colors.textMuted, fontSize: getScaledFontSize(12 * scale), flexShrink: 1 },
            ]}
            numberOfLines={1}
            allowFontScaling={true}
          >
            {item.location?.address}
          </Text>
          {distanceText ? (
            <Text
              style={[
                styles.listRowMetaHighlight,
                { color: colors.primaryAccessible, fontSize: getScaledFontSize(11 * scale) },
              ]}
              allowFontScaling={true}
            >
              • {distanceText}
            </Text>
          ) : item.visitDurationMin ? (
            <Text
              style={[
                styles.listRowMetaHighlight,
                { color: colors.textMuted, fontSize: getScaledFontSize(11 * scale) },
              ]}
              allowFontScaling={true}
            >
              • {item.visitDurationMin} {minutesLabel}
            </Text>
          ) : null}
        </View>
      </View>

      <CalmPressable
        style={[
          styles.listRowBookmark,
          { backgroundColor: isFav ? (colorBlindMode ? '#0284C7' : '#D97706') : colors.surfaceMuted },
          highContrast && [styles.highContrastSmallBorder, { borderColor: hcBorderColor }],
        ]}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        onPress={() => onToggleFavorite(item.id)}
        accessible={true}
        accessibilityRole="button"
        accessibilityLabel={favoriteA11yLabel}
        accessibilityState={{ selected: isFav }}
      >
        <Ionicons
          name={isFav ? 'bookmark' : 'bookmark-outline'}
          size={17 * scale}
          color={isFav ? '#FFFFFF' : colors.textDark}
        />
      </CalmPressable>
    </CalmPressable>
  );
});

/**
 * Główny ekran katalogowy i pulpit turystyczny (ExploreScreen).
 * Spełnia standardy dostępności WCAG 2.1 (AA):
 * - Minimalny rozmiar dotyku każdego elementu (Touch Target >= 48x48 dp)
 * - Pełne wsparcie dla czytników ekranu (TalkBack / VoiceOver)
 * - Dynamiczne skalowanie fontów, wysoki kontrast, tryb dla daltonistów,
 *   pełne filtrowanie po kategoriach oraz sortowanie wg odległości GPS.
 *
 * @param {object} navigation - Obiekt nawigacji React Navigation
 */
export default function ExploreScreen({ navigation }) {
  const { scale, styles } = useScaledStyles(createStyles);
  const insets = useSafeAreaInsets();
  const { colors, highContrast, colorBlindMode, isDarkMode, getScaledFontSize } = useAccessibility();
  const { t, translatePlace } = useLanguage();

  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('all');
  const [sortByNearest, setSortByNearest] = useState(false);
  const [viewMode, setViewMode] = useState('carousel'); // 'carousel' | 'list'
  const [userCoords, setUserCoords] = useState(() => getCachedUserLocation());
  const [isMapReady, setIsMapReady] = useState(false);

  const { isFavorite, toggleFavorite, favoriteCount } = useFavorites();

  useEffect(() => {
    let isMounted = true;
    let idleId = null;
    let timeoutId = null;

    if (typeof globalThis.requestIdleCallback === 'function') {
      idleId = globalThis.requestIdleCallback(
        () => {
          if (isMounted) setIsMapReady(true);
        },
        { timeout: 300 }
      );
    } else {
      timeoutId = setTimeout(() => {
        if (isMounted) setIsMapReady(true);
      }, 180);
    }

    return () => {
      isMounted = false;
      if (idleId !== null && typeof globalThis.cancelIdleCallback === 'function') {
        globalThis.cancelIdleCallback(idleId);
      }
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
      }
    };
  }, []);

  // Szybkie pobranie pozycji GPS (natychmiastowy odczyt z cache / ostatniej znanej lokalizacji OS)
  const fetchUserLocation = useCallback(async (askPermission = false) => {
    const result = await resolveFastUserLocation({
      askPermission,
      onLocation: (coords) => setUserCoords(coords),
    });
    return result.granted;
  }, []);

  useEffect(() => {
    fetchUserLocation(false);
  }, [fetchUserLocation]);

  // Przełączenie sortowania "Najbliżej mnie" (z pobraniem uprawnień GPS w razie potrzeby)
  const handleToggleSortNearest = useCallback(async () => {
    Haptics.selectionAsync().catch(() => {});
    if (!sortByNearest && !userCoords) {
      await fetchUserLocation(true);
    }
    setSortByNearest((prev) => !prev);
  }, [sortByNearest, userCoords, fetchUserLocation]);

  // Mapa odległości w metrach od aktualnej pozycji turysty do każdego obiektu
  const distanceMap = useMemo(() => {
    if (!userCoords) return {};
    const map = {};
    PLACES.forEach((p) => {
      if (p.location?.latitude && p.location?.longitude) {
        map[p.id] = getDistanceMeters(
          userCoords.latitude,
          userCoords.longitude,
          p.location.latitude,
          p.location.longitude
        );
      }
    });
    return map;
  }, [userCoords]);

  // Liczniki obiektów w poszczególnych kategoriach
  const categoryCounts = useMemo(() => {
    const counts = {
      all: PLACES.length,
      favorites: favoriteCount,
      monuments: 0,
      architecture: 0,
      memorials: 0,
      nature: 0,
    };
    PLACES.forEach((p) => {
      if (p.categoryId && counts[p.categoryId] !== undefined) {
        counts[p.categoryId] += 1;
      }
    });
    return counts;
  }, [favoriteCount]);

  // Dynamiczne filtrowanie i sortowanie przetłumaczonych obiektów
  const filteredPlaces = useMemo(() => {
    let list = PLACES.map((p) => translatePlace(p));

    if (activeFilter === 'favorites') {
      list = list.filter((p) => isFavorite(p.id));
    } else if (activeFilter !== 'all') {
      list = list.filter((p) => p.categoryId === activeFilter);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (p) =>
          p.title?.toLowerCase().includes(q) ||
          p.category?.toLowerCase().includes(q) ||
          p.shortDescription?.toLowerCase().includes(q) ||
          p.location?.address?.toLowerCase().includes(q)
      );
    }

    if (sortByNearest && userCoords) {
      list = [...list].sort((a, b) => {
        const distA = distanceMap[a.id] ?? Number.MAX_SAFE_INTEGER;
        const distB = distanceMap[b.id] ?? Number.MAX_SAFE_INTEGER;
        return distA - distB;
      });
    }

    return list;
  }, [searchQuery, activeFilter, isFavorite, translatePlace, sortByNearest, userCoords, distanceMap]);

  // Stabilna referencja do nawigacji do karty zabytku
  const handleCardPress = useCallback(
    (placeId) => {
      navigation.navigate('CastleDetail', { placeId });
    },
    [navigation]
  );

  // Szybkie wyznaczenie zoptymalizowanej trasy spacerowej ze wszystkich ulubionych zabytków
  const handleBuildFavoritesRoute = useCallback(() => {
    const favoriteRouteIds = optimizeRouteOrderByGps(
      filteredPlaces.map((p) => p.id),
      userCoords
    );
    if (favoriteRouteIds.length < 2) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    navigation.navigate('Map', {
      routePlaces: favoriteRouteIds,
      optimizeByGps: true,
      initialPlaceId: null,
      focusTimestamp: Date.now(),
    });
  }, [filteredPlaces, userCoords, navigation]);

  const minutesLabel = t('explore.minutes');
  const wheelchairLabel = t('explore.wheelchair');
  const openCardHint = t('explore.openCardHint');
  const hcBorderColor = colors.highContrastBorder || colors.borderLight;

  // Zoptymalizowana funkcja renderowania pojedynczego elementu karuzeli FlashList
  const renderPlaceCard = useCallback(
    ({ item }) => {
      const fav = isFavorite(item.id);
      return (
        <PlaceCardItem
          item={item}
          distanceText={distanceMap[item.id] != null ? formatDistance(distanceMap[item.id]) : null}
          minutesLabel={minutesLabel}
          wheelchairLabel={wheelchairLabel}
          openCardHint={openCardHint}
          favoriteA11yLabel={
            fav
              ? t('explore.removeFavorite', { title: item.title })
              : t('explore.addFavorite', { title: item.title })
          }
          onPress={handleCardPress}
          isFav={fav}
          onToggleFavorite={toggleFavorite}
          scale={scale}
          colors={colors}
          highContrast={highContrast}
          colorBlindMode={colorBlindMode}
          getScaledFontSize={getScaledFontSize}
          styles={styles}
        />
      );
    },
    [
      distanceMap,
      minutesLabel,
      wheelchairLabel,
      openCardHint,
      t,
      handleCardPress,
      isFavorite,
      toggleFavorite,
      scale,
      colors,
      highContrast,
      colorBlindMode,
      getScaledFontSize,
      styles,
    ]
  );

  // Zoptymalizowana funkcja renderowania pojedynczego wiersza pionowego FlashList
  const renderPlaceRow = useCallback(
    ({ item }) => {
      const fav = isFavorite(item.id);
      return (
        <PlaceListRowItem
          item={item}
          distanceText={distanceMap[item.id] != null ? formatDistance(distanceMap[item.id]) : null}
          minutesLabel={minutesLabel}
          openCardHint={openCardHint}
          favoriteA11yLabel={
            fav
              ? t('explore.removeFavorite', { title: item.title })
              : t('explore.addFavorite', { title: item.title })
          }
          onPress={handleCardPress}
          isFav={fav}
          onToggleFavorite={toggleFavorite}
          scale={scale}
          colors={colors}
          highContrast={highContrast}
          colorBlindMode={colorBlindMode}
          getScaledFontSize={getScaledFontSize}
          styles={styles}
        />
      );
    },
    [
      distanceMap,
      minutesLabel,
      openCardHint,
      t,
      handleCardPress,
      isFavorite,
      toggleFavorite,
      scale,
      colors,
      highContrast,
      colorBlindMode,
      getScaledFontSize,
      styles,
    ]
  );

  const placeKeyExtractor = useCallback((item) => item.id, []);

  const cardWidth = Math.round(220 * scale);
  const cardGap = Math.round(16 * scale);
  const cardItemWidth = cardWidth + cardGap;

  const CarouselSeparator = useCallback(
    () => <View style={{ width: cardGap }} />,
    [cardGap]
  );

  const ListRowSeparator = useCallback(
    () => <View style={{ height: 10 * scale }} />,
    [scale]
  );

  const listExtraData = useMemo(
    () => ({
      distanceMap,
      favoriteCount,
      highContrast,
      colorBlindMode,
      isDarkMode,
      scale,
    }),
    [distanceMap, favoriteCount, highContrast, colorBlindMode, isDarkMode, scale]
  );

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.backgroundLight }]} edges={['top']}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: 85 * scale + insets.bottom },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* 1. Nagłówek z przyciskami Ustawień i Informacji prawnych */}
        <View
          style={[
            styles.header,
            highContrast && [styles.highContrastBorderBottom, { borderBottomColor: hcBorderColor }],
          ]}
        >
          <Text
            style={[
              styles.headerTitle,
              { color: colors.textDark, fontSize: getScaledFontSize(32 * scale) },
            ]}
            accessible={true}
            accessibilityRole="header"
          >
            {t('nav.explore')}
          </Text>

          <View style={styles.headerActions}>
            {/* Przycisk przejścia do Ustawień Dostępności i Dokumentów Prawnych */}
            <TouchableOpacity
              style={styles.iconButton}
              activeOpacity={0.7}
              onPress={() => navigation.navigate('Settings')}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel={t('settings.title')}
              accessibilityHint={t('explore.openSettingsHint')}
            >
              <Ionicons
                name="settings-outline"
                size={24 * scale}
                color={colors.textDark}
              />
            </TouchableOpacity>
          </View>
        </View>

        {/* 2. Pasek wyszukiwania z obsługą skalowania fontów */}
        <View style={styles.searchRow}>
          <View
            style={[
              styles.searchBar,
              { backgroundColor: colors.white, borderColor: colors.borderLight },
              highContrast && [styles.highContrastCard, { borderColor: hcBorderColor }],
            ]}
          >
            <Ionicons
              name="search-outline"
              size={22 * scale}
              color={colors.textMuted}
              style={styles.searchIcon}
            />
            <TextInput
              style={[
                styles.searchInput,
                { color: colors.textDark, fontSize: getScaledFontSize(15 * scale) },
              ]}
              placeholder={t('explore.searchPlaceholder')}
              placeholderTextColor={colors.textMuted}
              value={searchQuery}
              onChangeText={setSearchQuery}
              maxLength={80}
              allowFontScaling={true}
              accessible={true}
              accessibilityLabel={t('explore.searchPlaceholder')}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity
                style={styles.clearSearchButton}
                onPress={() => setSearchQuery('')}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                accessible={true}
                accessibilityRole="button"
                accessibilityLabel={t('explore.clearSearch')}
              >
                <Ionicons name="close-circle" size={22 * scale} color={colors.textMuted} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* 3. Przewijany pasek wszystkich filtrów kategorii (Wszystkie, Ulubione, Zabytki, Architektura, Miejsca pamięci, Parki) */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterPillsScroll}
        >
          {CATEGORY_FILTERS.map((cat) => {
            const isSelected = activeFilter === cat.id;
            const isFavFilter = cat.id === 'favorites';
            const activeBg = isFavFilter
              ? colorBlindMode
                ? '#0284C7'
                : '#D97706'
              : colors.primary;
            const activeFg =
              isFavFilter && !colorBlindMode ? '#FFFFFF' : isFavFilter ? '#FFFFFF' : colors.onPrimary || '#FFFFFF';
            const label = t(cat.i18nKey);
            const count = categoryCounts[cat.id] ?? 0;

            return (
              <CalmPressable
                key={cat.id}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: isSelected ? activeBg : colors.white,
                    borderColor: isSelected ? 'transparent' : colors.borderLight,
                  },
                  isSelected && styles.filterPillActive,
                  highContrast && [styles.highContrastFilterPill, { borderColor: hcBorderColor }],
                ]}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setActiveFilter(cat.id);
                }}
                accessible={true}
                accessibilityRole="tab"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={`${label} (${count})`}
              >
                <Ionicons
                  name={isFavFilter && isSelected ? 'bookmark' : cat.icon}
                  size={15 * scale}
                  color={isSelected ? activeFg : colors.textDark}
                />
                <Text
                  style={[
                    styles.filterPillText,
                    {
                      color: isSelected ? activeFg : colors.textDark,
                      fontSize: getScaledFontSize(13 * scale),
                    },
                  ]}
                  allowFontScaling={true}
                >
                  {label} ({count})
                </Text>
              </CalmPressable>
            );
          })}
        </ScrollView>

        {/* Pasek licznika wyników, sortowania GPS oraz przełącznika widoku (Karuzela / Lista) */}
        <View style={styles.listToolbarRow}>
          <Text
            style={[
              styles.placesCountText,
              { color: colors.textMuted, fontSize: getScaledFontSize(12 * scale) },
            ]}
            allowFontScaling={true}
          >
            {t('explore.placesCount', { count: filteredPlaces.length })}
          </Text>

          <View style={styles.toolbarActions}>
            <CalmPressable
              style={[
                styles.sortToggleBtn,
                {
                  backgroundColor: sortByNearest ? colors.primaryLight : colors.white,
                  borderColor: sortByNearest ? colors.primary : colors.borderLight,
                },
                highContrast && [styles.highContrastFilterPill, { borderColor: hcBorderColor }],
              ]}
              onPress={handleToggleSortNearest}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessible={true}
              accessibilityRole="button"
              accessibilityState={{ selected: sortByNearest }}
              accessibilityLabel={sortByNearest ? t('explore.sortByNearest') : t('explore.sortDefault')}
            >
              <Ionicons
                name={sortByNearest ? 'navigate' : 'navigate-outline'}
                size={14 * scale}
                color={sortByNearest ? colors.primary : colors.textSecondary}
              />
              <Text
                style={[
                  styles.sortToggleText,
                  {
                    color: sortByNearest ? colors.primary : colors.textSecondary,
                    fontSize: getScaledFontSize(12 * scale),
                  },
                ]}
                allowFontScaling={true}
              >
                {t('explore.sortByNearest')}
              </Text>
            </CalmPressable>

            <CalmPressable
              style={[
                styles.viewToggleBtn,
                {
                  backgroundColor: viewMode === 'list' ? colors.primaryLight : colors.white,
                  borderColor: viewMode === 'list' ? colors.primary : colors.borderLight,
                },
                highContrast && [styles.highContrastFilterPill, { borderColor: hcBorderColor }],
              ]}
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                setViewMode((prev) => (prev === 'carousel' ? 'list' : 'carousel'));
              }}
              hitSlop={{ top: 8, bottom: 8, left: 6, right: 8 }}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel={viewMode === 'carousel' ? t('explore.viewList') : t('explore.viewCarousel')}
              accessibilityState={{ selected: viewMode === 'list' }}
            >
              <Ionicons
                name={viewMode === 'carousel' ? 'list-outline' : 'albums-outline'}
                size={16 * scale}
                color={viewMode === 'list' ? colors.primary : colors.textSecondary}
              />
            </CalmPressable>
          </View>
        </View>

        {/* Przycisk szybkiego wyznaczenia trasy na mapie dla zakładki Ulubione */}
        {activeFilter === 'favorites' && filteredPlaces.length >= 2 && (
          <View style={styles.favoritesRouteCtaWrapper}>
            <CalmPressable
              style={[
                styles.favoritesRouteCta,
                {
                  backgroundColor: colors.primaryLight,
                  borderColor: colors.primary,
                },
                highContrast && [styles.highContrastCard, { borderColor: hcBorderColor }],
              ]}
              onPress={handleBuildFavoritesRoute}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel={t('explore.buildFavoritesRoute', { count: filteredPlaces.length })}
            >
              <Ionicons name="trail-sign-outline" size={18 * scale} color={colors.primaryAccessible} />
              <Text
                style={[
                  styles.favoritesRouteCtaText,
                  { color: colors.primaryAccessible, fontSize: getScaledFontSize(13 * scale) },
                ]}
                numberOfLines={1}
                allowFontScaling={true}
              >
                {t('explore.buildFavoritesRoute', { count: filteredPlaces.length })}
              </Text>
              <Ionicons name="arrow-forward" size={16 * scale} color={colors.primaryAccessible} />
            </CalmPressable>
          </View>
        )}

        {/* 4. Pozioma lista kart zabytków */}
        {filteredPlaces.length === 0 ? (
          <View style={styles.emptyContainer} accessible={true} accessibilityRole="text">
            <Ionicons
              name={activeFilter === 'favorites' ? 'bookmark-outline' : 'search-outline'}
              size={36 * scale}
              color={colors.textMuted}
              style={{ marginBottom: 8 * scale }}
            />
            <Text
              style={[
                styles.emptyText,
                { color: colors.textDark, fontSize: getScaledFontSize(15 * scale) },
              ]}
              allowFontScaling={true}
            >
              {activeFilter === 'favorites' && !searchQuery.trim()
                ? t('explore.favoritesEmpty')
                : t('explore.noResults')}
            </Text>
            {activeFilter === 'favorites' && !searchQuery.trim() && (
              <Text
                style={[
                  styles.emptySubText,
                  { color: colors.textMuted, fontSize: getScaledFontSize(13 * scale) },
                ]}
                allowFontScaling={true}
              >
                {t('explore.favoritesEmptySub')}
              </Text>
            )}
            {searchQuery.trim().length > 0 && (
              <CalmPressable
                style={[
                  styles.clearSearchCta,
                  { backgroundColor: colors.primaryLight, borderColor: colors.primary },
                ]}
                onPress={() => setSearchQuery('')}
                accessible={true}
                accessibilityRole="button"
                accessibilityLabel={t('explore.clearSearch')}
              >
                <Text
                  style={[
                    styles.clearSearchCtaText,
                    { color: colors.primary, fontSize: getScaledFontSize(13 * scale) },
                  ]}
                  allowFontScaling={true}
                >
                  {t('explore.clearSearch')}
                </Text>
              </CalmPressable>
            )}
          </View>
        ) : viewMode === 'list' ? (
          <FadeInView key={`list_${activeFilter}_${sortByNearest}`} duration={160}>
            <View style={styles.verticalListContainer}>
              {filteredPlaces.map((item, idx) => (
                <React.Fragment key={item.id}>
                  {idx > 0 && <ListRowSeparator />}
                  {renderPlaceRow({ item })}
                </React.Fragment>
              ))}
            </View>
          </FadeInView>
        ) : (
          <FadeInView key={`${activeFilter}_${sortByNearest}`} duration={160}>
            <View style={{ minHeight: 316 * scale }}>
              <FlashList
                horizontal
                data={filteredPlaces}
                renderItem={renderPlaceCard}
                keyExtractor={placeKeyExtractor}
                ItemSeparatorComponent={CarouselSeparator}
                extraData={listExtraData}
                drawDistance={cardItemWidth * 3}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.cardsScroll}
              />
            </View>
          </FadeInView>
        )}

        {/* 5. Nagłówek sekcji mapy */}
        <View style={styles.sectionHeader}>
          <Text
            style={[
              styles.sectionTitle,
              { color: colors.textDark, fontSize: getScaledFontSize(20 * scale) },
            ]}
            accessible={true}
            accessibilityRole="header"
          >
            {t('nav.map')}
          </Text>
          <CalmPressable
            style={styles.moreButton}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            onPress={() => navigation.navigate('Map')}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel={t('explore.mapFullScreen')}
          >
            <Text
              style={[
                styles.sectionMoreText,
                { color: colors.primary, fontSize: getScaledFontSize(14 * scale) },
              ]}
              allowFontScaling={true}
            >
              {t('explore.mapFullScreen')}
            </Text>
          </CalmPressable>
        </View>

        {/* 6. Widżet podglądu mapy satelitarnej (zoptymalizowany trybem Lite na Androidzie) */}
        <CalmPressable
          style={[
            styles.mapCardContainer,
            highContrast && [styles.highContrastCard, { borderColor: hcBorderColor }],
          ]}
          onPress={() => navigation.navigate('Map')}
          accessible={true}
          accessibilityRole="button"
          accessibilityLabel={`${t('explore.mapGpsTitle')}. ${t('explore.mapTapToOpen')}`}
        >
          <View style={StyleSheet.absoluteFillObject} pointerEvents="none">
            {!isMapReady ? (
              <View
                style={[
                  styles.mapPlaceholder,
                  { backgroundColor: isDarkMode ? '#16171B' : '#E2E8F0' },
                ]}
              >
                <Ionicons
                  name="map-outline"
                  size={44 * scale}
                  color={isDarkMode ? '#333333' : '#CBD5E1'}
                />
              </View>
            ) : (
              <MapView
                style={styles.embeddedMap}
                provider={PROVIDER_DEFAULT}
                initialRegion={KOZUCHOW_REGION}
                mapType="hybrid"
                liteMode={Platform.OS === 'android'}
                scrollEnabled={false}
                zoomEnabled={false}
                rotateEnabled={false}
                pitchEnabled={false}
                userInterfaceStyle={isDarkMode ? 'dark' : 'light'}
                showsUserLocation={false}
                showsCompass={false}
                toolbarEnabled={false}
              >
                {PLACES.map((place) => (
                  <Marker
                    key={`${place.id}_${isDarkMode}_${highContrast}_${colorBlindMode}`}
                    tracksViewChanges={false}
                    coordinate={{
                      latitude: place.location.latitude,
                      longitude: place.location.longitude,
                    }}
                  >
                    <View
                      style={[
                        styles.miniMarker,
                        {
                          backgroundColor: colors.primary,
                          borderColor: isDarkMode ? colors.white : '#FFFFFF',
                        },
                        highContrast && [styles.highContrastMarker, { borderColor: hcBorderColor }],
                      ]}
                    >
                      <Ionicons
                        name={getCategoryIconName(place.categoryId)}
                        size={12 * scale}
                        color={colors.onPrimary || '#FFFFFF'}
                      />
                    </View>
                  </Marker>
                ))}
              </MapView>
            )}
          </View>

          <View
            style={[
              styles.mapInfoBar,
              { backgroundColor: colors.white, borderColor: colors.borderLight },
            ]}
            pointerEvents="none"
          >
            <View style={styles.mapInfoTextWrapper}>
              <Text
                style={[
                  styles.mapInfoTitle,
                  { color: colors.textDark, fontSize: getScaledFontSize(14 * scale) },
                ]}
                allowFontScaling={true}
              >
                {t('explore.mapGpsTitle')}
              </Text>
              <Text
                style={[
                  styles.mapInfoSubtitle,
                  { color: colors.textMuted, fontSize: getScaledFontSize(11 * scale) },
                ]}
                allowFontScaling={true}
              >
                {t('explore.mapTapToOpen')}
              </Text>
            </View>
            <View
              style={[
                styles.mapActionButton,
                { backgroundColor: colors.primary },
                highContrast && [styles.highContrastActionButton, { borderColor: hcBorderColor }],
              ]}
            >
              <Ionicons name="navigate" size={18 * scale} color={colors.onPrimary || '#FFFFFF'} />
            </View>
          </View>
        </CalmPressable>
      </ScrollView>

      {/* 7. Wspólny dolny pasek nawigacyjny */}
      <BottomNavBar activeTab="Explore" navigation={navigation} />
    </SafeAreaView>
  );
}

const createStyles = (scale) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
    },
    scrollContent: {
      paddingBottom: 100 * scale,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20 * scale,
      paddingTop: 10 * scale,
      paddingBottom: 12 * scale,
    },
    highContrastBorderBottom: {
      borderBottomWidth: 2,
    },
    headerTitle: {
      fontWeight: '800',
      letterSpacing: -0.5,
    },
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4 * scale,
    },
    iconButton: {
      minWidth: 48 * scale,
      minHeight: 48 * scale,
      justifyContent: 'center',
      alignItems: 'center',
      borderRadius: 24 * scale,
    },
    searchRow: {
      paddingHorizontal: 20 * scale,
      marginBottom: 14 * scale,
    },
    searchBar: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 50 * scale,
      borderRadius: 25 * scale,
      paddingHorizontal: 16 * scale,
      borderWidth: 1,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.04,
      shadowRadius: 6,
      elevation: 2,
    },
    highContrastCard: {
      borderWidth: 2.5,
      shadowOpacity: 0,
      elevation: 0,
    },
    searchIcon: {
      marginRight: 8 * scale,
    },
    searchInput: {
      flex: 1,
      minHeight: 44 * scale,
      paddingVertical: 6 * scale,
    },
    clearSearchButton: {
      minWidth: 44 * scale,
      minHeight: 44 * scale,
      justifyContent: 'center',
      alignItems: 'center',
    },
    filterPillsScroll: {
      paddingHorizontal: 20 * scale,
      paddingBottom: 12 * scale,
      gap: 8 * scale,
    },
    filterPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6 * scale,
      paddingHorizontal: 14 * scale,
      paddingVertical: 8 * scale,
      borderRadius: 18 * scale,
      minHeight: 42 * scale,
      borderWidth: 1,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.05,
      shadowRadius: 3,
      elevation: 2,
    },
    filterPillActive: {
      borderColor: 'transparent',
    },
    filterPillText: {
      fontWeight: '700',
    },
    highContrastFilterPill: {
      borderWidth: 2,
    },
    listToolbarRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20 * scale,
      marginBottom: 12 * scale,
    },
    placesCountText: {
      fontWeight: '600',
      flex: 1,
      marginRight: 10 * scale,
    },
    toolbarActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8 * scale,
    },
    sortToggleBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5 * scale,
      paddingHorizontal: 12 * scale,
      paddingVertical: 6 * scale,
      minHeight: 38 * scale,
      borderRadius: 14 * scale,
      borderWidth: 1,
    },
    sortToggleText: {
      fontWeight: '700',
    },
    viewToggleBtn: {
      width: 44 * scale,
      height: 44 * scale,
      minWidth: 44,
      minHeight: 44,
      borderRadius: 14 * scale,
      borderWidth: 1,
      justifyContent: 'center',
      alignItems: 'center',
    },
    verticalListContainer: {
      paddingHorizontal: 20 * scale,
    },
    listRowCard: {
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: 18 * scale,
      borderWidth: 1,
      padding: 10 * scale,
      gap: 12 * scale,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 6,
      elevation: 2,
    },
    listRowImage: {
      width: 80 * scale,
      height: 80 * scale,
      borderRadius: 12 * scale,
      backgroundColor: '#16171B',
    },
    listRowBody: {
      flex: 1,
      gap: 3 * scale,
    },
    listRowTitle: {
      fontWeight: '700',
    },
    listRowMeta: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6 * scale,
    },
    listRowMetaHighlight: {
      fontWeight: '700',
    },
    listRowBookmark: {
      width: 44 * scale,
      height: 44 * scale,
      minWidth: 44,
      minHeight: 44,
      borderRadius: 22 * scale,
      justifyContent: 'center',
      alignItems: 'center',
    },
    emptyContainer: {
      padding: 30 * scale,
      alignItems: 'center',
      justifyContent: 'center',
    },
    emptyText: {
      fontWeight: '700',
      textAlign: 'center',
      marginBottom: 6 * scale,
    },
    emptySubText: {
      textAlign: 'center',
      lineHeight: 18 * scale,
      paddingHorizontal: 20 * scale,
    },
    clearSearchCta: {
      marginTop: 14 * scale,
      paddingHorizontal: 16 * scale,
      paddingVertical: 10 * scale,
      minHeight: 44 * scale,
      borderRadius: 16 * scale,
      borderWidth: 1,
      justifyContent: 'center',
      alignItems: 'center',
    },
    clearSearchCtaText: {
      fontWeight: '700',
    },
    favoritesRouteCtaWrapper: {
      paddingHorizontal: 20 * scale,
      marginBottom: 12 * scale,
    },
    favoritesRouteCta: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8 * scale,
      paddingHorizontal: 14 * scale,
      paddingVertical: 11 * scale,
      minHeight: 48 * scale,
      borderRadius: 16 * scale,
      borderWidth: 1,
    },
    favoritesRouteCtaText: {
      flex: 1,
      fontWeight: '700',
    },
    cardsScroll: {
      paddingLeft: 20 * scale,
      paddingRight: 20 * scale,
      paddingBottom: 12 * scale,
    },
    placeCard: {
      width: Math.round(220 * scale),
      minHeight: 300 * scale,
      borderRadius: 22 * scale,
      padding: 10 * scale,
      borderWidth: 1,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.06,
      shadowRadius: 10,
      elevation: 3,
    },
    cardImageWrapper: {
      position: 'relative',
      width: '100%',
      height: 185 * scale,
      borderRadius: 16 * scale,
      overflow: 'hidden',
      backgroundColor: '#16171B',
    },
    cardImage: {
      width: '100%',
      height: '100%',
    },
    cardDurationBadge: {
      position: 'absolute',
      top: 10 * scale,
      left: 10 * scale,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4 * scale,
      paddingHorizontal: 8 * scale,
      paddingVertical: 4 * scale,
      borderRadius: 10 * scale,
      backgroundColor: 'rgba(14, 15, 20, 0.78)',
      zIndex: 4,
    },
    cardDistanceBadge: {
      position: 'absolute',
      bottom: 8 * scale,
      left: 10 * scale,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4 * scale,
      paddingHorizontal: 8 * scale,
      paddingVertical: 4 * scale,
      borderRadius: 10 * scale,
      backgroundColor: 'rgba(14, 15, 20, 0.85)',
      zIndex: 4,
    },
    cardOverlayBadgeText: {
      color: '#FFFFFF',
      fontWeight: '700',
    },
    cardBookmark: {
      position: 'absolute',
      top: 10 * scale,
      right: 10 * scale,
      width: 40 * scale,
      height: 40 * scale,
      minWidth: 40,
      minHeight: 40,
      borderRadius: 20 * scale,
      backgroundColor: 'rgba(0, 0, 0, 0.48)',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 5,
    },
    highContrastSmallBorder: {
      borderWidth: 2,
    },
    cardContent: {
      flex: 1,
      justifyContent: 'space-between',
      paddingTop: 8 * scale,
      paddingBottom: 4 * scale,
      paddingHorizontal: 4 * scale,
    },
    cardCategoryLabel: {
      fontWeight: '800',
      textTransform: 'uppercase',
      letterSpacing: 0.4,
    },
    cardTitle: {
      fontWeight: '700',
      marginVertical: 2 * scale,
    },
    cardSubtitle: {
      fontWeight: '500',
    },
    sectionHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: 20 * scale,
      marginTop: 18 * scale,
      marginBottom: 12 * scale,
    },
    sectionTitle: {
      fontWeight: '800',
    },
    moreButton: {
      minHeight: 48 * scale,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 6 * scale,
    },
    sectionMoreText: {
      fontWeight: '700',
    },
    mapCardContainer: {
      marginHorizontal: 20 * scale,
      height: 175 * scale,
      borderRadius: 22 * scale,
      overflow: 'hidden',
      position: 'relative',
      backgroundColor: '#16171B',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.15,
      shadowRadius: 10,
      elevation: 5,
    },
    embeddedMap: {
      width: '100%',
      height: '100%',
    },
    mapPlaceholder: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      paddingBottom: 42 * scale,
    },
    miniMarker: {
      width: 26 * scale,
      height: 26 * scale,
      borderRadius: 13 * scale,
      borderWidth: 2 * scale,
      justifyContent: 'center',
      alignItems: 'center',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.3,
      shadowRadius: 3,
      elevation: 4,
    },
    highContrastMarker: {
      borderWidth: 3,
    },
    mapInfoBar: {
      position: 'absolute',
      bottom: 12 * scale,
      left: 12 * scale,
      right: 12 * scale,
      padding: 12 * scale,
      borderRadius: 16 * scale,
      borderWidth: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
      elevation: 3,
    },
    mapInfoTextWrapper: {
      flex: 1,
      marginRight: 8 * scale,
    },
    mapInfoTitle: {
      fontWeight: '700',
    },
    mapInfoSubtitle: {
      fontWeight: '500',
      marginTop: 2 * scale,
    },
    mapActionButton: {
      width: 40 * scale,
      height: 40 * scale,
      borderRadius: 20 * scale,
      justifyContent: 'center',
      alignItems: 'center',
    },
    highContrastActionButton: {
      borderWidth: 2,
    },
  });
