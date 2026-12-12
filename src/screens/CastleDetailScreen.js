// src/screens/CastleDetailScreen.js
import React, { useEffect, useState, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  Modal,
  ScrollView,
  Platform,
  AccessibilityInfo,
  findNodeHandle,
  Share,
} from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { placesService } from '../services/placesService';
import { useAccessibility } from '../context/AccessibilityContext';
import { useFavorites } from '../context/FavoritesContext';
import { useLanguage } from '../context/LanguageContext';
import { useScaledStyles } from '../hooks/useScale';
import { getImageSource } from '../utils/imageSource';
import { getCategoryIconName, openExternalWalkingDirections } from '../utils/geo';
import AudioGuideButton from '../components/AudioGuideButton';
import CalmPressable from '../components/CalmPressable';

/**
 * Ekran szczegółów zabytku lub sali ekspozycyjnej (CastleDetailScreen).
 * Prezentuje galerię zdjęć (expo-image z cachingiem dyskowym), audioprzewodnik (Text-to-Speech),
 * pełny opis historyczny, kartę ciekawostki ("Czy wiesz, że..."), praktyczne informacje
 * (godziny otwarcia, czas zwiedzania, dostępność dla wózków, kod tabliczki QR)
 * oraz horyzontalną listę sal muzealnych (w przypadku Zamku).
 *
 * Spełnia standardy dostępności cyfrowej WCAG 2.1 AA.
 *
 * @param {object} route - Parametry trasy ({ placeId, placeData })
 * @param {object} navigation - Obiekt nawigacji React Navigation
 */
export default function CastleDetailScreen({ route, navigation }) {
  const placeId = route?.params?.placeId || 'place_01';
  const placeDataParam = route?.params?.placeData || null;

  const { scale, styles, windowWidth, windowHeight } = useScaledStyles(createStyles);
  const { colors, isDarkMode, highContrast, colorBlindMode, reduceMotion, getScaledFontSize } =
    useAccessibility();
  const { isFavorite, toggleFavorite } = useFavorites();
  const { t, translatePlace } = useLanguage();
  const hcBorderColor = colors.highContrastBorder || colors.borderLight;

  // Synchroniczny odczyt z pamięci eliminuje zbędne migotanie wskaźnika ładowania (0 ms opóźnienia)
  const place = useMemo(
    () =>
      placeDataParam ||
      placesService.getPlaceByIdSync(placeId) ||
      placesService.resolvePlaceFromStringSync(placeId),
    [placeId, placeDataParam]
  );

  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [lightboxVisible, setLightboxVisible] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [isZoomed, setIsZoomed] = useState(false);
  const lastLightboxTapRef = useRef(0);
  const lightboxScrollRef = useRef(null);

  // Dynamicznie przetłumaczony zabytek (wraz z zagnieżdżonymi salami)
  const displayPlace = useMemo(() => {
    return place ? translatePlace(place) : null;
  }, [place, translatePlace]);

  // Obiekt nadrzędny (np. Zamek Kożuchów dla sal muzealnych)
  const parentDisplayPlace = useMemo(() => {
    if (!displayPlace?.parentPlaceId) return null;
    const rawParent = placesService.getPlaceByIdSync(displayPlace.parentPlaceId);
    return rawParent ? translatePlace(rawParent) : null;
  }, [displayPlace?.parentPlaceId, translatePlace]);

  const isFav = place ? isFavorite(place.id) : false;

  // Funkcja udostępnienia zabytku za pomocą natywnego modułu Share
  const handleSharePlace = async () => {
    if (!displayPlace) return;
    try {
      // Bez współrzędnych nie dołączamy żadnego linku (domena visit-kozuchow.pl nie istnieje
      // i mogłaby zostać zarejestrowana przez osobę trzecią)
      const mapsLine =
        displayPlace.location?.latitude && displayPlace.location?.longitude
          ? `\n🗺️ https://maps.google.com/?q=${displayPlace.location.latitude},${displayPlace.location.longitude}`
          : '';

      const shareMessage = `🏰 ${displayPlace.title}\n\n${
        displayPlace.shortDescription || ''
      }\n\n📍 ${displayPlace.location?.address || 'Kożuchów'}${mapsLine}\n\n${t('common.appName')}`;

      await Share.share({
        title: displayPlace.title,
        message: shareMessage,
      });
    } catch (_e) {}
  };

  const galleryRef = useRef(null);
  const titleRef = useRef(null);

  const cardWidth = Math.round(windowWidth * 0.72);
  const cardGap = Math.round(14 * scale);

  useEffect(() => {
    setActiveImageIndex(0);
  }, [placeId, placeDataParam]);

  // =========================================================================
  // WCAG / DOSTĘPNOŚĆ: ZARZĄDZANIE FOKUSEM DLA CZYTNIKÓW EKRANU (a11y)
  // =========================================================================
  useEffect(() => {
    if (place && titleRef.current) {
      const handle = findNodeHandle(titleRef.current);
      if (handle) {
        AccessibilityInfo.setAccessibilityFocus(handle);
      }
    }
  }, [place]);

  // Pełna lista fotografii do galerii (zdjęcie główne + miniatury)
  const galleryList = useMemo(() => {
    if (!place) return [];
    const list = [];
    if (place.imageUri) list.push(place.imageUri);
    if (Array.isArray(place.galleryImages) && place.galleryImages.length > 0) {
      list.push(...place.galleryImages);
    }
    return list;
  }, [place]);

  const handleScroll = (event) => {
    const layoutWidth = event.nativeEvent.layoutMeasurement?.width || windowWidth;
    if (layoutWidth <= 0) return;
    const slide = Math.round(event.nativeEvent.contentOffset.x / layoutWidth);
    if (slide !== activeImageIndex && slide >= 0 && slide < galleryList.length) {
      setActiveImageIndex(slide);
    }
  };

  const openLightbox = (index = activeImageIndex) => {
    setLightboxIndex(index);
    setIsZoomed(false);
    setLightboxVisible(true);
    setTimeout(() => {
      lightboxScrollRef.current?.scrollTo?.({ x: index * windowWidth, animated: false });
    }, 30);
  };

  const closeLightbox = () => {
    setIsZoomed(false);
    setLightboxVisible(false);
  };

  const handleLightboxImageTap = () => {
    const now = Date.now();
    if (now - lastLightboxTapRef.current < 300) {
      setIsZoomed((prev) => !prev);
      lastLightboxTapRef.current = 0;
    } else {
      lastLightboxTapRef.current = now;
    }
  };

  const handleLightboxScroll = (event) => {
    if (isZoomed) return;
    const layoutWidth = event.nativeEvent.layoutMeasurement?.width || windowWidth;
    if (layoutWidth <= 0) return;
    const slide = Math.round(event.nativeEvent.contentOffset.x / layoutWidth);
    if (slide !== lightboxIndex && slide >= 0 && slide < galleryList.length) {
      setLightboxIndex(slide);
      setActiveImageIndex(slide);
    }
  };

  if (!place || !displayPlace) {
    return (
      <SafeAreaView style={[styles.centerContainer, { backgroundColor: colors.white }]}>
        <Ionicons name="alert-circle-outline" size={56 * scale} color={colors.danger} />
        <Text
          style={[
            styles.errorTitle,
            { color: colors.textDark, fontSize: getScaledFontSize(18 * scale) },
          ]}
          allowFontScaling={true}
        >
          {t('explore.noResults')}
        </Text>
        <TouchableOpacity
          style={[styles.errorBackButton, { backgroundColor: colors.primary }]}
          onPress={() => {
            if (navigation.canGoBack()) {
              navigation.goBack();
            } else {
              navigation.replace('Explore');
            }
          }}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessible={true}
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
        >
          <Ionicons name="arrow-back" size={20 * scale} color={colors.onPrimary || '#FFFFFF'} />
          <Text
            style={[
              styles.errorBackButtonText,
              { color: colors.onPrimary || '#FFFFFF', fontSize: getScaledFontSize(14 * scale) },
            ]}
            allowFontScaling={true}
          >
            {t('common.back')}
          </Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  // Tekst do narracji lektora TTS (tytuł, adres, opis główny oraz ciekawostka historyczna)
  const audioText = [
    displayPlace.title,
    displayPlace.location?.address || '',
    displayPlace.fullDescription || displayPlace.shortDescription || '',
    displayPlace.funFact ? `${t('detail.funFactTitle')} ${displayPlace.funFact}` : '',
  ]
    .filter(Boolean)
    .join('. ');

  const funFactAccent = colorBlindMode ? '#0284C7' : '#D97706';
  const funFactBg = isDarkMode
    ? colorBlindMode
      ? 'rgba(2, 132, 199, 0.16)'
      : 'rgba(217, 119, 6, 0.15)'
    : colorBlindMode
    ? '#E0F2FE'
    : '#FEF3C7';

  return (
    <View style={[styles.container, { backgroundColor: colors.white }]}>
      <ScrollView
        bounces={false}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Galeria fotografii zabytku (expo-image z pełnoekranowym podglądem Lightbox) */}
        <View style={[styles.heroContainer, { height: windowHeight * 0.45 }]}>
          {galleryList.length > 1 ? (
            <ScrollView
              ref={galleryRef}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={handleScroll}
              scrollEventThrottle={16}
            >
              {galleryList.map((imgItem, idx) => (
                <Pressable
                  key={`img_${idx}`}
                  onPress={() => openLightbox(idx)}
                  accessible={true}
                  accessibilityRole="imagebutton"
                  accessibilityLabel={`${displayPlace.title} (${idx + 1}/${galleryList.length})`}
                  accessibilityHint={t('detail.zoomPhotoHint')}
                >
                  <Image
                    source={getImageSource(imgItem)}
                    style={{ width: windowWidth, height: '100%' }}
                    contentFit="cover"
                    transition={reduceMotion ? 0 : 200}
                    cachePolicy="memory-disk"
                  />
                </Pressable>
              ))}
            </ScrollView>
          ) : (
            <Pressable
              style={{ width: windowWidth, height: '100%' }}
              onPress={() => openLightbox(0)}
              accessible={true}
              accessibilityRole="imagebutton"
              accessibilityLabel={displayPlace.title}
              accessibilityHint={t('detail.zoomPhotoHint')}
            >
              <Image
                source={getImageSource(displayPlace.imageUri)}
                style={{ width: windowWidth, height: '100%' }}
                contentFit="cover"
                transition={reduceMotion ? 0 : 200}
                cachePolicy="memory-disk"
              />
            </Pressable>
          )}

          {/* Górny pasek akcji: Powrót + Ulubione + Udostępnij (min. 48x48 dp) */}
          <SafeAreaView style={styles.backButtonSafeArea} edges={['top']}>
            <CalmPressable
              style={[
                styles.backPill,
                { backgroundColor: isDarkMode ? 'rgba(36, 36, 36, 0.94)' : 'rgba(255, 255, 255, 0.94)' },
                highContrast && [styles.highContrastBorder, { borderColor: hcBorderColor }],
              ]}
              onPress={() => {
                if (navigation.canGoBack()) {
                  navigation.goBack();
                } else {
                  navigation.replace('Explore');
                }
              }}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel={t('common.back')}
            >
              <Ionicons name="arrow-back" size={22 * scale} color={colors.textDark} />
            </CalmPressable>

            <View style={styles.heroRightActions}>
              <CalmPressable
                style={[
                  styles.backPill,
                  { backgroundColor: isDarkMode ? 'rgba(36, 36, 36, 0.94)' : 'rgba(255, 255, 255, 0.94)' },
                  isFav && {
                    backgroundColor: colorBlindMode ? '#0284C7' : '#D97706',
                  },
                  highContrast && [styles.highContrastBorder, { borderColor: hcBorderColor }],
                ]}
                onPress={() => toggleFavorite(displayPlace.id)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessible={true}
                accessibilityRole="button"
                accessibilityLabel={
                  isFav
                    ? t('explore.removeFavorite', { title: displayPlace.title })
                    : t('explore.addFavorite', { title: displayPlace.title })
                }
                accessibilityState={{ selected: isFav }}
              >
                <Ionicons
                  name={isFav ? 'bookmark' : 'bookmark-outline'}
                  size={20 * scale}
                  color={isFav ? '#FFFFFF' : colors.textDark}
                />
              </CalmPressable>

              <CalmPressable
                style={[
                  styles.backPill,
                  { backgroundColor: isDarkMode ? 'rgba(36, 36, 36, 0.94)' : 'rgba(255, 255, 255, 0.94)' },
                  highContrast && [styles.highContrastBorder, { borderColor: hcBorderColor }],
                ]}
                onPress={handleSharePlace}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessible={true}
                accessibilityRole="button"
                accessibilityLabel={`${t('detail.shareTitle')} ${displayPlace.title}`}
              >
                <Ionicons name="share-social-outline" size={20 * scale} color={colors.textDark} />
              </CalmPressable>
            </View>
          </SafeAreaView>

          {/* Przycisk powiększenia zdjęcia na pełny ekran */}
          {galleryList.length > 0 && (
            <CalmPressable
              style={styles.zoomBadgeButton}
              onPress={() => openLightbox(activeImageIndex)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel={t('detail.zoomPhotoHint')}
            >
              <Ionicons name="expand-outline" size={16 * scale} color="#FFFFFF" />
            </CalmPressable>
          )}

          {/* Kropki paginacji ukryte przed czytnikiem ekranu */}
          {galleryList.length > 1 && (
            <View
              style={styles.dotsWrapper}
              pointerEvents="none"
              accessible={false}
              importantForAccessibility="no-hide-descendants"
            >
              {galleryList.map((_, idx) => (
                <View
                  key={`dot_${idx}`}
                  style={[styles.dot, activeImageIndex === idx && styles.dotActive]}
                />
              ))}
            </View>
          )}
        </View>

        {/* Główna karta treści zabytku */}
        <View
          style={[
            styles.contentCard,
            { backgroundColor: colors.white },
            highContrast && [styles.highContrastContentCard, { borderTopColor: hcBorderColor }],
          ]}
        >
          {/* Ścieżka nawigacji do obiektu nadrzędnego (np. dla sal wewnątrz Zamku) */}
          {parentDisplayPlace ? (
            <CalmPressable
              style={[
                styles.parentBreadcrumb,
                { backgroundColor: colors.surfaceMuted, borderColor: colors.borderLight },
                highContrast && [styles.highContrastBorder, { borderColor: hcBorderColor }],
              ]}
              onPress={() => navigation.push('CastleDetail', { placeId: parentDisplayPlace.id })}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel={t('detail.locatedIn', { parent: parentDisplayPlace.title })}
            >
              <Ionicons name="business-outline" size={14 * scale} color={colors.primaryAccessible} />
              <Text
                style={[
                  styles.parentBreadcrumbText,
                  { color: colors.textDark, fontSize: getScaledFontSize(12 * scale) },
                ]}
                numberOfLines={1}
                allowFontScaling={true}
              >
                {t('detail.locatedIn', { parent: parentDisplayPlace.title })}
              </Text>
              <Ionicons name="chevron-forward" size={14 * scale} color={colors.textMuted} />
            </CalmPressable>
          ) : null}

          {/* Etykieta kategorii obiektu */}
          {displayPlace.category ? (
            <View
              style={[
                styles.categoryBadge,
                { backgroundColor: colors.primaryLight },
                highContrast && [styles.highContrastBorder, { borderColor: hcBorderColor }],
              ]}
            >
              <Ionicons
                name={getCategoryIconName(displayPlace.categoryId)}
                size={13 * scale}
                color={colors.primaryAccessible}
              />
              <Text
                style={[
                  styles.categoryBadgeText,
                  { color: colors.primaryAccessible, fontSize: getScaledFontSize(11 * scale) },
                ]}
                allowFontScaling={true}
              >
                {displayPlace.category}
              </Text>
            </View>
          ) : null}

          <Text
            ref={titleRef}
            style={[
              styles.mainTitle,
              { color: colors.textDark, fontSize: getScaledFontSize(28 * scale) },
            ]}
            accessible={true}
            accessibilityRole="header"
            allowFontScaling={true}
          >
            {displayPlace.title}
          </Text>

          {displayPlace.location?.address ? (
            <View
              style={styles.locationRow}
              accessible={true}
              accessibilityLabel={`${t('detail.address')}: ${displayPlace.location.address}`}
            >
              <Ionicons
                name="location-sharp"
                size={18 * scale}
                color={colors.primaryAccessible}
              />
              <Text
                style={[
                  styles.locationText,
                  { color: colors.primaryAccessible, fontSize: getScaledFontSize(14 * scale) },
                ]}
                allowFontScaling={true}
              >
                {displayPlace.location.address}
              </Text>
            </View>
          ) : null}

          {/* Wiersz akcji: Pokaż na mapie wewnętrznej + Nawiguj pieszo (Google / Apple Maps) */}
          {displayPlace.location?.latitude && displayPlace.location?.longitude ? (
            <View style={styles.mapActionsRow}>
              <CalmPressable
                style={[
                  styles.mapButton,
                  { backgroundColor: colors.primaryLight, borderColor: colors.primary },
                  highContrast && [
                    styles.highContrastMapButton,
                    { borderColor: hcBorderColor, backgroundColor: colors.white },
                  ],
                ]}
                onPress={() =>
                  navigation.navigate('Map', {
                    initialPlaceId: displayPlace.parentPlaceId || displayPlace.id,
                  })
                }
                hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                accessible={true}
                accessibilityRole="button"
                accessibilityLabel={`${t('detail.showOnMap')}: ${displayPlace.title}`}
              >
                <Ionicons name="map" size={18 * scale} color={colors.primary} />
                <Text
                  style={[
                    styles.mapButtonText,
                    { color: colors.primary, fontSize: getScaledFontSize(13 * scale) },
                  ]}
                  allowFontScaling={true}
                >
                  {t('detail.showOnMap')}
                </Text>
              </CalmPressable>

              <CalmPressable
                style={[
                  styles.mapButton,
                  { backgroundColor: colors.primary, borderColor: colors.primary },
                  highContrast && [
                    styles.highContrastMapButton,
                    { borderColor: hcBorderColor },
                  ],
                ]}
                onPress={() =>
                  openExternalWalkingDirections(
                    displayPlace.location.latitude,
                    displayPlace.location.longitude,
                    displayPlace.title
                  )
                }
                hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                accessible={true}
                accessibilityRole="button"
                accessibilityLabel={`${t('detail.navigateExternal')}: ${displayPlace.title}`}
              >
                <Ionicons name="walk-outline" size={18 * scale} color={colors.onPrimary || '#FFFFFF'} />
                <Text
                  style={[
                    styles.mapButtonText,
                    { color: colors.onPrimary || '#FFFFFF', fontSize: getScaledFontSize(13 * scale) },
                  ]}
                  allowFontScaling={true}
                >
                  {t('detail.navigateExternal')}
                </Text>
              </CalmPressable>
            </View>
          ) : null}

          {/* Nagłówek opisu z przyciskiem audioprzewodnika TTS */}
          <View style={styles.infoSectionHeader}>
            <Text
              style={[
                styles.sectionTitle,
                { color: colors.textDark, fontSize: getScaledFontSize(22 * scale) },
              ]}
              accessibilityRole="header"
              allowFontScaling={true}
            >
              {t('detail.tabs.description')}
            </Text>

            <AudioGuideButton text={audioText} style={styles.audioBtn} />
          </View>

          <Text
            style={[
              styles.descriptionText,
              { color: colors.textPrimary, fontSize: getScaledFontSize(15 * scale) },
            ]}
            allowFontScaling={true}
          >
            {displayPlace.fullDescription || displayPlace.shortDescription}
          </Text>

          {/* Karta ciekawostki historycznej ("Czy wiesz, że...") */}
          {displayPlace.funFact ? (
            <View
              style={[
                styles.funFactCard,
                {
                  backgroundColor: funFactBg,
                  borderColor: funFactAccent,
                },
                highContrast && [styles.highContrastBorder, { borderColor: hcBorderColor }],
              ]}
              accessible={true}
              accessibilityRole="text"
              accessibilityLabel={`${t('detail.funFactTitle')} ${displayPlace.funFact}`}
            >
              <View style={styles.funFactHeaderRow}>
                <Ionicons name="bulb" size={20 * scale} color={funFactAccent} />
                <Text
                  style={[
                    styles.funFactTitle,
                    { color: colors.textDark, fontSize: getScaledFontSize(15 * scale) },
                  ]}
                  allowFontScaling={true}
                >
                  {t('detail.funFactTitle')}
                </Text>
              </View>
              <Text
                style={[
                  styles.funFactBody,
                  { color: colors.textPrimary, fontSize: getScaledFontSize(14 * scale) },
                ]}
                allowFontScaling={true}
              >
                {displayPlace.funFact}
              </Text>
            </View>
          ) : null}

          {/* Sekcja informacji praktycznych (godziny otwarcia, czas zwiedzania, dostępność, kod QR) */}
          <View
            style={[
              styles.practicalCard,
              {
                backgroundColor: colors.backgroundLight,
                borderColor: colors.borderLight,
              },
              highContrast && [styles.highContrastBorder, { borderColor: hcBorderColor }],
            ]}
          >
            <Text
              style={[
                styles.practicalSectionTitle,
                { color: colors.textDark, fontSize: getScaledFontSize(18 * scale) },
              ]}
              accessibilityRole="header"
              allowFontScaling={true}
            >
              {t('detail.tabs.practical')}
            </Text>

            {displayPlace.openingHours ? (
              <View style={styles.practicalRow}>
                <View style={[styles.practicalIconBox, { backgroundColor: colors.white }]}>
                  <Ionicons name="time-outline" size={18 * scale} color={colors.primaryAccessible} />
                </View>
                <View style={styles.practicalTextCol}>
                  <Text
                    style={[
                      styles.practicalLabel,
                      { color: colors.textMuted, fontSize: getScaledFontSize(11 * scale) },
                    ]}
                    allowFontScaling={true}
                  >
                    {t('detail.openingHours')}
                  </Text>
                  <Text
                    style={[
                      styles.practicalValue,
                      { color: colors.textDark, fontSize: getScaledFontSize(13 * scale) },
                    ]}
                    allowFontScaling={true}
                  >
                    {displayPlace.openingHours}
                  </Text>
                </View>
              </View>
            ) : null}

            {displayPlace.visitDurationMin ? (
              <View style={styles.practicalRow}>
                <View style={[styles.practicalIconBox, { backgroundColor: colors.white }]}>
                  <Ionicons name="hourglass-outline" size={18 * scale} color={colors.primaryAccessible} />
                </View>
                <View style={styles.practicalTextCol}>
                  <Text
                    style={[
                      styles.practicalLabel,
                      { color: colors.textMuted, fontSize: getScaledFontSize(11 * scale) },
                    ]}
                    allowFontScaling={true}
                  >
                    {t('detail.duration')}
                  </Text>
                  <Text
                    style={[
                      styles.practicalValue,
                      { color: colors.textDark, fontSize: getScaledFontSize(13 * scale) },
                    ]}
                    allowFontScaling={true}
                  >
                    ~{displayPlace.visitDurationMin} {t('explore.minutes')}
                  </Text>
                </View>
              </View>
            ) : null}

            {typeof displayPlace.isWheelchairAccessible === 'boolean' ? (
              <View style={styles.practicalRow}>
                <View style={[styles.practicalIconBox, { backgroundColor: colors.white }]}>
                  <Ionicons
                    name="accessibility-outline"
                    size={18 * scale}
                    color={
                      displayPlace.isWheelchairAccessible
                        ? colorBlindMode
                          ? '#0284C7'
                          : '#16A34A'
                        : colors.textMuted
                    }
                  />
                </View>
                <View style={styles.practicalTextCol}>
                  <Text
                    style={[
                      styles.practicalLabel,
                      { color: colors.textMuted, fontSize: getScaledFontSize(11 * scale) },
                    ]}
                    allowFontScaling={true}
                  >
                    {t('detail.accessibilityTitle')}
                  </Text>
                  <Text
                    style={[
                      styles.practicalValue,
                      { color: colors.textDark, fontSize: getScaledFontSize(13 * scale) },
                    ]}
                    allowFontScaling={true}
                  >
                    {displayPlace.isWheelchairAccessible
                      ? t('detail.wheelchairAccessible')
                      : t('detail.wheelchairNotAccessible')}
                  </Text>
                </View>
              </View>
            ) : null}

            {displayPlace.qrCode ? (
              <View style={[styles.practicalRow, { marginBottom: 0 }]}>
                <View style={[styles.practicalIconBox, { backgroundColor: colors.white }]}>
                  <Ionicons name="qr-code-outline" size={18 * scale} color={colors.primaryAccessible} />
                </View>
                <View style={styles.practicalTextCol}>
                  <Text
                    style={[
                      styles.practicalLabel,
                      { color: colors.textMuted, fontSize: getScaledFontSize(11 * scale) },
                    ]}
                    allowFontScaling={true}
                  >
                    {t('detail.qrCodeLabel')}
                  </Text>
                  <Text
                    style={[
                      styles.practicalValue,
                      { color: colors.textDark, fontSize: getScaledFontSize(13 * scale) },
                    ]}
                    allowFontScaling={true}
                  >
                    {displayPlace.qrCode}
                  </Text>
                </View>
              </View>
            ) : null}
          </View>

          {/* Sekcja ekspozycji i sal wewnętrznych */}
          {Array.isArray(displayPlace.rooms) && displayPlace.rooms.length > 0 && (
            <View style={styles.roomsSection}>
              <Text
                style={[
                  styles.roomsSectionTitle,
                  { color: colors.textDark, fontSize: getScaledFontSize(20 * scale) },
                ]}
                accessibilityRole="header"
                allowFontScaling={true}
              >
                {t('detail.roomsTitle')}
              </Text>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                snapToInterval={cardWidth + cardGap}
                decelerationRate="fast"
                contentContainerStyle={styles.roomsScrollTrack}
              >
                {displayPlace.rooms.map((room, idx) => (
                  <TouchableOpacity
                    key={room.id}
                    style={[
                      styles.roomCard,
                      {
                        width: cardWidth,
                        marginRight: idx === displayPlace.rooms.length - 1 ? 0 : cardGap,
                        backgroundColor: colors.backgroundLight,
                        borderColor: colors.borderLight,
                      },
                      highContrast && [styles.highContrastBorder, { borderColor: hcBorderColor }],
                    ]}
                    activeOpacity={0.85}
                    onPress={() =>
                      navigation.push('CastleDetail', {
                        placeId: room.id,
                      })
                    }
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    accessible={true}
                    accessibilityRole="button"
                    accessibilityLabel={`${room.title}. ${room.shortDescription}`}
                  >
                    <Image
                      source={getImageSource(room.imageUri)}
                      style={styles.roomImage}
                      contentFit="cover"
                      transition={200}
                      cachePolicy="memory-disk"
                      accessible={true}
                      accessibilityRole="image"
                      accessibilityLabel={room.title}
                    />
                    <View style={styles.roomInfo}>
                      <View style={styles.roomHeaderRow}>
                        <Text
                          style={[
                            styles.roomTitle,
                            { color: colors.textDark, fontSize: getScaledFontSize(15 * scale) },
                          ]}
                          numberOfLines={1}
                          allowFontScaling={true}
                        >
                          {room.title}
                        </Text>
                        <Ionicons
                          name="chevron-forward-circle-outline"
                          size={22 * scale}
                          color={colors.primaryAccessible}
                        />
                      </View>
                      <Text
                        style={[
                          styles.roomDescription,
                          { color: colors.textSecondary, fontSize: getScaledFontSize(12 * scale) },
                        ]}
                        numberOfLines={2}
                        allowFontScaling={true}
                      >
                        {room.shortDescription}
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Pełnoekranowy podgląd fotografii (Lightbox z powiększeniem 2.2x) */}
      <Modal
        visible={lightboxVisible}
        transparent={true}
        animationType={reduceMotion ? 'none' : 'fade'}
        onRequestClose={closeLightbox}
      >
        <View style={styles.lightboxBackdrop}>
          <SafeAreaView style={styles.lightboxHeader} edges={['top']}>
            <Text style={styles.lightboxCounter}>
              {galleryList.length > 0 ? `${lightboxIndex + 1} / ${galleryList.length}` : ''}
            </Text>

            <View style={styles.lightboxHeaderActions}>
              <TouchableOpacity
                style={styles.lightboxIconBtn}
                onPress={() => setIsZoomed((prev) => !prev)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessible={true}
                accessibilityRole="button"
                accessibilityLabel={t('detail.doubleTapZoom')}
              >
                <Ionicons
                  name={isZoomed ? 'contract-outline' : 'expand-outline'}
                  size={22 * scale}
                  color="#FFFFFF"
                />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.lightboxIconBtn}
                onPress={closeLightbox}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessible={true}
                accessibilityRole="button"
                accessibilityLabel={t('common.close')}
              >
                <Ionicons name="close" size={26 * scale} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </SafeAreaView>

          {isZoomed ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.lightboxZoomScrollContent}
              centerContent={true}
            >
              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.lightboxZoomScrollContent}
                centerContent={true}
              >
                <Pressable onPress={handleLightboxImageTap}>
                  <Image
                    source={getImageSource(galleryList[lightboxIndex] || displayPlace.imageUri)}
                    style={{ width: windowWidth * 2.2, height: windowHeight * 1.4 }}
                    contentFit="contain"
                    cachePolicy="memory-disk"
                  />
                </Pressable>
              </ScrollView>
            </ScrollView>
          ) : (
            <ScrollView
              ref={lightboxScrollRef}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={handleLightboxScroll}
              scrollEventThrottle={16}
            >
              {galleryList.map((imgItem, idx) => (
                <Pressable
                  key={`lb_${idx}`}
                  onPress={handleLightboxImageTap}
                  style={{
                    width: windowWidth,
                    height: '100%',
                    justifyContent: 'center',
                    alignItems: 'center',
                  }}
                >
                  <Image
                    source={getImageSource(imgItem)}
                    style={{ width: windowWidth, height: windowHeight * 0.76 }}
                    contentFit="contain"
                    cachePolicy="memory-disk"
                  />
                </Pressable>
              ))}
            </ScrollView>
          )}

          <SafeAreaView style={styles.lightboxFooter} edges={['bottom']} pointerEvents="none">
            <Text style={styles.lightboxCaption} numberOfLines={1}>
              {displayPlace.title}
            </Text>
            <Text style={styles.lightboxHint}>{t('detail.doubleTapZoom')}</Text>
          </SafeAreaView>
        </View>
      </Modal>
    </View>
  );
}

const createStyles = (scale) =>
  StyleSheet.create({
    container: {
      flex: 1,
    },
    centerContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 24 * scale,
    },
    errorTitle: {
      fontWeight: '700',
      marginBottom: 16 * scale,
    },
    errorBackButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8 * scale,
      paddingHorizontal: 20 * scale,
      minWidth: 48 * scale,
      minHeight: 48 * scale,
      borderRadius: 14 * scale,
      justifyContent: 'center',
    },
    errorBackButtonText: {
      color: '#FFFFFF',
      fontWeight: '700',
    },
    scrollContent: {
      flexGrow: 1,
    },
    heroContainer: {
      width: '100%',
      position: 'relative',
      backgroundColor: '#16171B',
    },
    backButtonSafeArea: {
      position: 'absolute',
      top: 10 * scale,
      left: 18 * scale,
      right: 18 * scale,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      zIndex: 10,
    },
    heroRightActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10 * scale,
    },
    backPill: {
      width: 48 * scale,
      height: 48 * scale,
      minWidth: 48,
      minHeight: 48,
      borderRadius: 24 * scale,
      backgroundColor: 'rgba(255, 255, 255, 0.94)',
      justifyContent: 'center',
      alignItems: 'center',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.15,
      shadowRadius: 4,
      elevation: 4,
    },
    highContrastBorder: {
      borderWidth: 2.5,
    },
    zoomBadgeButton: {
      position: 'absolute',
      bottom: 36 * scale,
      right: 18 * scale,
      width: 44 * scale,
      height: 44 * scale,
      minWidth: 44,
      minHeight: 44,
      borderRadius: 22 * scale,
      backgroundColor: 'rgba(15, 23, 42, 0.68)',
      justifyContent: 'center',
      alignItems: 'center',
      zIndex: 8,
    },
    dotsWrapper: {
      position: 'absolute',
      bottom: 40 * scale,
      left: 0,
      right: 0,
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      gap: 6 * scale,
      zIndex: 5,
    },
    dot: {
      width: 8 * scale,
      height: 8 * scale,
      borderRadius: 4 * scale,
      backgroundColor: 'rgba(255, 255, 255, 0.55)',
    },
    dotActive: {
      width: 20 * scale,
      backgroundColor: '#FFFFFF',
    },
    contentCard: {
      flex: 1,
      marginTop: -26 * scale,
      borderTopLeftRadius: 32 * scale,
      borderTopRightRadius: 32 * scale,
      paddingTop: 22 * scale,
      paddingHorizontal: 20 * scale,
      paddingBottom: 44 * scale,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: -4 },
      shadowOpacity: 0.05,
      shadowRadius: 8,
      elevation: 5,
    },
    highContrastContentCard: {
      borderTopWidth: 3,
    },
    parentBreadcrumb: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'center',
      gap: 6 * scale,
      paddingHorizontal: 14 * scale,
      paddingVertical: 7 * scale,
      minHeight: 36 * scale,
      borderRadius: 18 * scale,
      borderWidth: 1,
      marginBottom: 10 * scale,
      maxWidth: '92%',
    },
    parentBreadcrumbText: {
      fontWeight: '700',
      flexShrink: 1,
    },
    categoryBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'center',
      gap: 6 * scale,
      paddingHorizontal: 12 * scale,
      paddingVertical: 5 * scale,
      borderRadius: 14 * scale,
      marginBottom: 10 * scale,
    },
    categoryBadgeText: {
      fontWeight: '800',
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    mainTitle: {
      fontWeight: '600',
      textAlign: 'center',
      fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
      letterSpacing: -0.5,
      marginBottom: 6 * scale,
    },
    locationRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6 * scale,
      marginBottom: 16 * scale,
      minHeight: 28 * scale,
    },
    locationText: {
      fontWeight: '700',
    },
    mapActionsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      alignItems: 'center',
      gap: 10 * scale,
      marginBottom: 20 * scale,
    },
    mapButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7 * scale,
      borderWidth: 1.5,
      borderRadius: 20 * scale,
      paddingHorizontal: 16 * scale,
      paddingVertical: 10 * scale,
      minHeight: 48 * scale,
    },
    highContrastMapButton: {
      borderWidth: 2.5,
    },
    mapButtonText: {
      fontWeight: '700',
    },
    infoSectionHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 14 * scale,
      minHeight: 48 * scale,
    },
    sectionTitle: {
      fontWeight: '600',
      textAlign: 'left',
      fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
    },
    audioBtn: {
      marginLeft: 12 * scale,
    },
    descriptionText: {
      lineHeight: 24 * scale,
      textAlign: 'left',
      marginBottom: 20 * scale,
    },
    funFactCard: {
      borderRadius: 18 * scale,
      borderWidth: 1,
      borderLeftWidth: 4.5 * scale,
      padding: 16 * scale,
      marginBottom: 20 * scale,
    },
    funFactHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8 * scale,
      marginBottom: 6 * scale,
    },
    funFactTitle: {
      fontWeight: '800',
    },
    funFactBody: {
      lineHeight: 21 * scale,
    },
    practicalCard: {
      borderRadius: 20 * scale,
      borderWidth: 1,
      padding: 16 * scale,
      marginBottom: 24 * scale,
    },
    practicalSectionTitle: {
      fontWeight: '700',
      marginBottom: 14 * scale,
      fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
    },
    practicalRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12 * scale,
      marginBottom: 12 * scale,
    },
    practicalIconBox: {
      width: 36 * scale,
      height: 36 * scale,
      borderRadius: 10 * scale,
      justifyContent: 'center',
      alignItems: 'center',
    },
    practicalTextCol: {
      flex: 1,
      justifyContent: 'center',
    },
    practicalLabel: {
      fontWeight: '700',
      textTransform: 'uppercase',
      letterSpacing: 0.4,
      marginBottom: 2 * scale,
    },
    practicalValue: {
      fontWeight: '600',
      lineHeight: 19 * scale,
    },
    roomsSection: {
      marginTop: 4 * scale,
    },
    roomsSectionTitle: {
      fontWeight: '600',
      marginBottom: 14 * scale,
      fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
    },
    roomsScrollTrack: {
      paddingRight: 20 * scale,
    },
    roomCard: {
      borderRadius: 18 * scale,
      overflow: 'hidden',
      borderWidth: 1,
      minHeight: 48 * scale,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 6,
      elevation: 2,
    },
    roomImage: {
      width: '100%',
      height: 120 * scale,
    },
    roomInfo: {
      padding: 12 * scale,
    },
    roomHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 4 * scale,
    },
    roomTitle: {
      flex: 1,
      fontWeight: '700',
      marginRight: 6 * scale,
    },
    roomDescription: {
      lineHeight: 16 * scale,
    },
    lightboxBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(14, 15, 20, 0.98)',
    },
    lightboxHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 18 * scale,
      paddingVertical: 8 * scale,
      zIndex: 10,
    },
    lightboxCounter: {
      color: '#F8FAFC',
      fontSize: 14 * scale,
      fontWeight: '700',
    },
    lightboxHeaderActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8 * scale,
    },
    lightboxIconBtn: {
      width: 48 * scale,
      height: 48 * scale,
      minWidth: 48,
      minHeight: 48,
      borderRadius: 24 * scale,
      backgroundColor: 'rgba(36, 36, 36, 0.82)',
      justifyContent: 'center',
      alignItems: 'center',
    },
    lightboxZoomScrollContent: {
      justifyContent: 'center',
      alignItems: 'center',
    },
    lightboxFooter: {
      paddingHorizontal: 20 * scale,
      paddingVertical: 12 * scale,
      alignItems: 'center',
    },
    lightboxCaption: {
      color: '#F8FAFC',
      fontSize: 15 * scale,
      fontWeight: '700',
      marginBottom: 2 * scale,
    },
    lightboxHint: {
      color: '#94A3B8',
      fontSize: 12 * scale,
    },
  });
