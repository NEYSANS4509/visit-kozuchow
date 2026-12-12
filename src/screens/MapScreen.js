// src/screens/MapScreen.js
import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { View, Text, StyleSheet, Platform, Share } from 'react-native';
import Animated, {
  Easing,
  useSharedValue,
  useAnimatedStyle,
  useAnimatedReaction,
  withTiming,
  cancelAnimation,
} from 'react-native-reanimated';
import { Image } from 'expo-image';
import MapView, { Marker, Polyline, PROVIDER_DEFAULT } from 'react-native-maps';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Location from 'expo-location';
import * as Haptics from 'expo-haptics';
import { PLACES } from '../data/places';
import { useAccessibility } from '../context/AccessibilityContext';
import { useLanguage } from '../context/LanguageContext';
import { useScaledStyles } from '../hooks/useScale';
import { getImageSource } from '../utils/imageSource';
import {
  getDistanceMeters,
  formatDistance,
  getBearingDegrees,
  getCardinalDirection,
  getCategoryIconName,
  openExternalWalkingDirections,
  getCachedUserLocation,
  resolveFastUserLocation,
  updateCachedUserLocation,
  optimizeRouteOrderByGps,
  calculateRouteStats,
} from '../utils/geo';
import CalmPressable from '../components/CalmPressable';
import FadeInView from '../components/FadeInView';
import BottomNavBar from '../components/BottomNavBar';
import CompassBadge from '../components/map/CompassBadge';
import ActiveRouteBanner from '../components/map/ActiveRouteBanner';
import RoutePlannerModal from '../components/map/RoutePlannerModal';

/**
 * Domyślne współrzędne centrum Kożuchowa (rynek / zamek).
 */
const KOZUCHOW_COORDINATES = {
  latitude: 51.7464,
  longitude: 15.5955,
  latitudeDelta: 0.012,
  longitudeDelta: 0.012,
};

/**
 * Przesunięcie kamery na południe (w stopniach szerokości geograficznej),
 * dzięki któremu zabytek pojawia się wyżej na ekranie i dolna karta informacyjna
 * nie zasłania pinezki ani obiektu.
 */
const CAMERA_LAT_OFFSET = 0.0018;

/**
 * Ekran pełnoekranowej interaktywnej mapy satelitarnej miasta (MapScreen).
 * Zapewnia:
 * 1. Stały widok satelitarny z nazwami ulic (mapType="hybrid").
 * 2. Niezależne od języka ikony kategorii pinezek (categoryId).
 * 3. Cyfrowy kompas i azymut w czasie rzeczywistym (watchHeadingAsync + azymut geograficzny do celu).
 * 4. Kreator własnych tras i wielojęzyczne szlaki AI z numeracją punktów i linią Polyline.
 * 5. Zintegrowany dolny pasek nawigacyjny (BottomNavBar) oraz zgodność z WCAG 2.1 AA.
 *
 * @param {object} route - Parametry trasy ({ initialPlaceId, routePlaces })
 * @param {object} navigation - Obiekt nawigacji React Navigation
 */
export default function MapScreen({ route, navigation }) {
  const initialPlaceId = route?.params?.initialPlaceId;
  const initialRoutePlaces = route?.params?.routePlaces;

  const insets = useSafeAreaInsets();
  const { scale, styles } = useScaledStyles(createStyles);
  const { colors, highContrast, colorBlindMode, isDarkMode, reduceMotion, getScaledFontSize } =
    useAccessibility();
  const { t, language, translatePlace } = useLanguage();
  const hcBorderColor = colors.highContrastBorder || colors.borderLight;

  const mapRef = useRef(null);

  // Bezpieczna inicjalizacja wybranego miejsca
  const initialPlace = useMemo(() => {
    if (initialPlaceId) {
      return PLACES.find((p) => p.id === initialPlaceId) || PLACES[0];
    }
    return PLACES[0];
  }, [initialPlaceId]);

  const [selectedPlace, setSelectedPlace] = useState(initialPlace);
  const [prevSelectedPlaceId, setPrevSelectedPlaceId] = useState(null);
  const [trackMarkerChanges, setTrackMarkerChanges] = useState(false);
  const currentSelectedIdRef = useRef(initialPlace?.id || null);
  const [userLocation, setUserLocation] = useState(() => getCachedUserLocation());
  const [hasLocationPermission, setHasLocationPermission] = useState(false);
  const hasSelectedClosestRef = useRef(false);

  useEffect(() => {
    const nextId = selectedPlace?.id || null;
    const prevId = currentSelectedIdRef.current;
    if (prevId !== nextId) {
      setPrevSelectedPlaceId(prevId);
      currentSelectedIdRef.current = nextId;
      setTrackMarkerChanges(true);
      const timer = setTimeout(() => {
        setTrackMarkerChanges(false);
        setPrevSelectedPlaceId(null);
      }, 220);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [selectedPlace?.id]);

  // Stan tras turystycznych
  const [activeRouteIds, setActiveRouteIds] = useState([]);
  const [currentRouteStopIndex, setCurrentRouteStopIndex] = useState(0);
  const [routeModalVisible, setRouteModalVisible] = useState(false);

  // Obsługa parametrów przekazanych do mapy (wybrany zabytek lub trasa z AI / katalogu)
  useEffect(() => {
    const routePlacesParam = route?.params?.routePlaces;
    const initialPlaceIdParam = route?.params?.initialPlaceId;

    if (Array.isArray(routePlacesParam) && routePlacesParam.length > 0) {
      const normalizedIds = route?.params?.optimizeByGps
        ? optimizeRouteOrderByGps(routePlacesParam, userLocation || getCachedUserLocation())
        : routePlacesParam;

      setActiveRouteIds(normalizedIds);
      setCurrentRouteStopIndex(0);

      const firstTarget = PLACES.find((p) => p.id === normalizedIds[0]);
      if (firstTarget?.location?.latitude && firstTarget?.location?.longitude) {
        setSelectedPlace(firstTarget);
      }

      const timer = setTimeout(() => {
        const coords = normalizedIds
          .map((id) => PLACES.find((p) => p.id === id))
          .filter((p) => p?.location?.latitude && p?.location?.longitude)
          .map((p) => ({ latitude: p.location.latitude, longitude: p.location.longitude }));

        if (coords.length > 1 && mapRef.current?.fitToCoordinates) {
          mapRef.current.fitToCoordinates(coords, {
            edgePadding: { top: 130, right: 60, bottom: 260, left: 60 },
            animated: !reduceMotion,
          });
        } else if (firstTarget?.location) {
          mapRef.current?.animateToRegion(
            {
              latitude: firstTarget.location.latitude - CAMERA_LAT_OFFSET,
              longitude: firstTarget.location.longitude,
              latitudeDelta: 0.008,
              longitudeDelta: 0.008,
            },
            reduceMotion ? 0 : 500
          );
        }
      }, 350);
      return () => clearTimeout(timer);
    } else if (initialPlaceIdParam) {
      const target = PLACES.find((p) => p.id === initialPlaceIdParam);
      if (target?.location?.latitude && target?.location?.longitude) {
        setSelectedPlace(target);
        const timer = setTimeout(() => {
          mapRef.current?.animateToRegion(
            {
              latitude: target.location.latitude - CAMERA_LAT_OFFSET,
              longitude: target.location.longitude,
              latitudeDelta: 0.006,
              longitudeDelta: 0.006,
            },
            reduceMotion ? 0 : 500
          );
        }, 350);
        return () => clearTimeout(timer);
      }
    }
  }, [route?.params?.initialPlaceId, route?.params?.routePlaces, route?.params?.focusTimestamp, reduceMotion]);

  // Aktywne śledzenie GPS i kompasu wyłącznie wtedy, gdy ekran mapy jest na pierwszym planie (oszczędność baterii i CPU)
  useFocusEffect(
    useCallback(() => {
      let isActive = true;
      let positionSub = null;
      let headingSub = null;

      const selectClosestIfNeeded = (coords) => {
        if (
          hasSelectedClosestRef.current ||
          initialPlaceId ||
          (initialRoutePlaces && initialRoutePlaces.length > 0)
        ) {
          return;
        }
        hasSelectedClosestRef.current = true;

        let closest = PLACES[0];
        let minDistance = Infinity;
        PLACES.forEach((place) => {
          if (place.location?.latitude && place.location?.longitude) {
            const dist = getDistanceMeters(
              coords.latitude,
              coords.longitude,
              place.location.latitude,
              place.location.longitude
            );
            if (dist != null && dist < minDistance) {
              minDistance = dist;
              closest = place;
            }
          }
        });
        setSelectedPlace(closest);
      };

      (async () => {
        try {
          const { granted } = await resolveFastUserLocation({
            askPermission: true,
            onLocation: (coords) => {
              if (!isActive) return;
              setHasLocationPermission(true);
              setUserLocation(coords);
              selectClosestIfNeeded(coords);
            },
          });

          if (!isActive || !granted) return;

          // Bieżąca aktualizacja pozycji podczas spaceru (co 6 metrów)
          const newPositionSub = await Location.watchPositionAsync(
            {
              accuracy: Location.Accuracy.Balanced,
              distanceInterval: 6,
            },
            (loc) => {
              if (isActive && loc?.coords) {
                const coords = {
                  latitude: loc.coords.latitude,
                  longitude: loc.coords.longitude,
                };
                updateCachedUserLocation(coords);
                setUserLocation(coords);
              }
            }
          );
          // Ekran mógł stracić fokus w trakcie oczekiwania: cleanup już się wykonał, więc sprzątamy sami
          if (!isActive) {
            newPositionSub.remove();
            return;
          }
          positionSub = newPositionSub;

          // Bieżący odczyt kompasu z zapisem bezpośrednio do SharedValue (zero re-renderów MapScreen przy obrocie)
          const newHeadingSub = await Location.watchHeadingAsync((headingObj) => {
            if (!isActive || !headingObj) return;
            const deg =
              headingObj.trueHeading >= 0 ? headingObj.trueHeading : headingObj.magHeading;
            if (typeof deg === 'number' && !isNaN(deg)) {
              const rounded = Math.round(deg) % 360;
              const prev = userHeadingSV.value;
              const rawDiff = prev < 0 ? 360 : Math.abs(rounded - prev);
              const angularDiff = Math.min(rawDiff, 360 - rawDiff);
              if (prev < 0 || angularDiff >= 4) {
                userHeadingSV.value = rounded;
              }
            }
          });
          if (!isActive) {
            newHeadingSub.remove();
            return;
          }
          headingSub = newHeadingSub;
        } catch (_err) {
          // Cicha obsługa w przypadku braku uprawnień lub niedostępności czujnika w emulatorze
        }
      })();

      return () => {
        isActive = false;
        positionSub?.remove();
        headingSub?.remove();
        positionSub = null;
        headingSub = null;
      };
    }, [initialPlaceId, initialRoutePlaces])
  );

  // Obiekty aktywnej trasy w kolejności przystanków z dynamicznym tłumaczeniem
  const activeRoutePlaces = useMemo(() => {
    return activeRouteIds
      .map((id) => PLACES.find((p) => p.id === id))
      .filter((p) => Boolean(p && p.location?.latitude && p.location?.longitude))
      .map((p) => translatePlace(p));
  }, [activeRouteIds, translatePlace]);

  // Współrzędne dla linii Polyline na mapie
  const routeCoordinates = useMemo(() => {
    return activeRoutePlaces.map((p) => ({
      latitude: p.location.latitude,
      longitude: p.location.longitude,
    }));
  }, [activeRoutePlaces]);

  const activeRouteStats = useMemo(() => {
    return calculateRouteStats(activeRouteIds);
  }, [activeRouteIds]);

  const handleCloseRouteModal = useCallback(() => {
    setRouteModalVisible(false);
  }, []);

  // Wycentrowanie mapy na lokalizacji użytkownika (lub prośba o uprawnienia)
  const handleRecenter = async () => {
    if (!hasLocationPermission) {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === 'granted') {
          setHasLocationPermission(true);
          const location = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          });
          const userCoords = {
            latitude: location.coords.latitude,
            longitude: location.coords.longitude,
          };
          setUserLocation(userCoords);
          mapRef.current?.animateToRegion(
            {
              latitude: userCoords.latitude,
              longitude: userCoords.longitude,
              latitudeDelta: 0.008,
              longitudeDelta: 0.008,
            },
            reduceMotion ? 0 : 500
          );
          return;
        }
      } catch (_err) {
        // Cicha obsługa w przypadku odmowy uprawnień geolokalizacyjnych
      }
    }

    if (userLocation && mapRef.current) {
      mapRef.current.animateToRegion(
        {
          latitude: userLocation.latitude,
          longitude: userLocation.longitude,
          latitudeDelta: 0.008,
          longitudeDelta: 0.008,
        },
        reduceMotion ? 0 : 500
      );
    } else if (mapRef.current) {
      mapRef.current.animateToRegion(
        {
          latitude: KOZUCHOW_COORDINATES.latitude - CAMERA_LAT_OFFSET,
          longitude: KOZUCHOW_COORDINATES.longitude,
          latitudeDelta: KOZUCHOW_COORDINATES.latitudeDelta,
          longitudeDelta: KOZUCHOW_COORDINATES.longitudeDelta,
        },
        reduceMotion ? 0 : 500
      );
    }
  };

  // Wybór punktu z mapy z przesunięciem ku górze ekranu
  const handleMarkerPress = (place) => {
    if (!place) return;
    setSelectedPlace(place);
    if (place.location?.latitude && place.location?.longitude) {
      mapRef.current?.animateToRegion(
        {
          latitude: place.location.latitude - CAMERA_LAT_OFFSET,
          longitude: place.location.longitude,
          latitudeDelta: 0.006,
          longitudeDelta: 0.006,
        },
        reduceMotion ? 0 : 400
      );
    }
  };

  // Cofnięcie do poprzedniego przystanku na aktywnej trasie
  const handlePrevRouteStop = useCallback(() => {
    if (activeRoutePlaces.length === 0) return;
    const prevIdx =
      (currentRouteStopIndex - 1 + activeRoutePlaces.length) % activeRoutePlaces.length;
    setCurrentRouteStopIndex(prevIdx);
    const prevPlace = activeRoutePlaces[prevIdx];
    if (prevPlace) {
      setSelectedPlace(prevPlace);
      mapRef.current?.animateToRegion(
        {
          latitude: prevPlace.location.latitude - CAMERA_LAT_OFFSET,
          longitude: prevPlace.location.longitude,
          latitudeDelta: 0.006,
          longitudeDelta: 0.006,
        },
        reduceMotion ? 0 : 500
      );
    }
  }, [activeRoutePlaces, currentRouteStopIndex, reduceMotion]);

  // Przejście do kolejnego przystanku na trasie
  const handleNextRouteStop = useCallback(() => {
    if (activeRoutePlaces.length === 0) return;
    const nextIdx = (currentRouteStopIndex + 1) % activeRoutePlaces.length;
    setCurrentRouteStopIndex(nextIdx);
    const nextPlace = activeRoutePlaces[nextIdx];
    if (nextPlace) {
      setSelectedPlace(nextPlace);
      mapRef.current?.animateToRegion(
        {
          latitude: nextPlace.location.latitude - CAMERA_LAT_OFFSET,
          longitude: nextPlace.location.longitude,
          latitudeDelta: 0.006,
          longitudeDelta: 0.006,
        },
        reduceMotion ? 0 : 500
      );
    }
  }, [activeRoutePlaces, currentRouteStopIndex, reduceMotion]);

  // Zakończenie aktywnej trasy turystycznej
  const handleEndRoute = useCallback(() => {
    setActiveRouteIds([]);
    setCurrentRouteStopIndex(0);
  }, []);

  // Wielojęzyczne udostępnienie wyznaczonej trasy turystycznej przez natywny moduł Share
  const handleShareActiveRoute = useCallback(async () => {
    if (activeRoutePlaces.length === 0) return;
    try {
      const stops = activeRoutePlaces
        .map((p, idx) => `${idx + 1}. ${p.title} (${p.location?.address || 'Kożuchów'})`)
        .join('\n');
      const distText = formatDistance(activeRouteStats.distanceMeters) || '0 m';
      const header = t('map.shareRouteHeader', {
        count: activeRoutePlaces.length,
        dist: distText,
      });
      const shareMsg = `🗺️ ${header}\n\n${stops}\n\n${t('common.appName')}`;
      await Share.share({
        title: t('map.shareRouteTitle'),
        message: shareMsg,
      });
    } catch (_e) {}
  }, [activeRoutePlaces, activeRouteStats.distanceMeters, t]);

  // Zastosowanie wyznaczonej trasy na mapie (własnej z optymalizacją GPS lub gotowego szlaku)
  const applyRoute = useCallback(
    (ids, shouldOptimizeByGps = true) => {
      if (!ids || ids.length === 0) return;
      const finalIds = shouldOptimizeByGps
        ? optimizeRouteOrderByGps(ids, userLocation || getCachedUserLocation())
        : ids;

      setActiveRouteIds(finalIds);
      setCurrentRouteStopIndex(0);
      setRouteModalVisible(false);

      const firstPlace = PLACES.find((p) => p.id === finalIds[0]);
      if (firstPlace?.location?.latitude && firstPlace?.location?.longitude) {
        setSelectedPlace(firstPlace);
        mapRef.current?.animateToRegion(
          {
            latitude: firstPlace.location.latitude - CAMERA_LAT_OFFSET,
            longitude: firstPlace.location.longitude,
            latitudeDelta: 0.008,
            longitudeDelta: 0.008,
          },
          reduceMotion ? 0 : 600
        );
      }
    },
    [reduceMotion, userLocation]
  );

  // Odległość zaznaczonego miejsca od pozycji użytkownika
  const currentDistance = useMemo(() => {
    if (!userLocation || !selectedPlace?.location?.latitude) return null;
    return getDistanceMeters(
      userLocation.latitude,
      userLocation.longitude,
      selectedPlace.location.latitude,
      selectedPlace.location.longitude
    );
  }, [userLocation, selectedPlace]);

  // Azymut geograficzny (bearing) i kierunek świata od turysty do wybranego zabytku
  const targetBearing = useMemo(() => {
    if (!userLocation || !selectedPlace?.location?.latitude) return null;
    return getBearingDegrees(
      userLocation.latitude,
      userLocation.longitude,
      selectedPlace.location.latitude,
      selectedPlace.location.longitude
    );
  }, [userLocation, selectedPlace]);

  const cardinalDirection = useMemo(() => {
    if (targetBearing == null) return '';
    return getCardinalDirection(targetBearing, language);
  }, [targetBearing, language]);

  // Płynny obrót igły kompasu na wątku UI (Reanimated SharedValue + worklet bez re-renderów MapScreen)
  const userHeadingSV = useSharedValue(-1);
  const targetBearingSV = useSharedValue(-1);
  const reduceMotionSV = useSharedValue(reduceMotion);
  const arrowHeadingSV = useSharedValue(0);
  const lastArrowAngleSV = useSharedValue(0);

  useEffect(() => {
    targetBearingSV.value = targetBearing != null ? targetBearing : -1;
  }, [targetBearing, targetBearingSV]);

  useEffect(() => {
    reduceMotionSV.value = reduceMotion;
  }, [reduceMotion, reduceMotionSV]);

  useAnimatedReaction(
    () => ({
      bearing: targetBearingSV.value,
      heading: userHeadingSV.value,
      reduced: reduceMotionSV.value,
    }),
    (next) => {
      if (next.bearing < 0) return;
      const relative =
        next.heading >= 0 ? (next.bearing - next.heading + 360) % 360 : next.bearing;
      const targetDeg = Math.round(relative - 45);

      if (next.reduced) {
        cancelAnimation(arrowHeadingSV);
        lastArrowAngleSV.value = targetDeg;
        arrowHeadingSV.value = targetDeg;
        return;
      }

      const current = lastArrowAngleSV.value;
      const normalizedCurrent = ((current % 360) + 360) % 360;
      const normalizedTarget = ((targetDeg % 360) + 360) % 360;
      let delta = normalizedTarget - normalizedCurrent;
      if (delta > 180) delta -= 360;
      if (delta < -180) delta += 360;

      const nextTarget = current + delta;
      lastArrowAngleSV.value = nextTarget;
      arrowHeadingSV.value = withTiming(nextTarget, {
        duration: 140,
        easing: Easing.out(Easing.quad),
      });
    }
  );

  const arrowAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${arrowHeadingSV.value}deg` }],
  }));

  // Dynamicznie przetłumaczone zaznaczone miejsce
  const currentPlace = useMemo(() => {
    return selectedPlace ? translatePlace(selectedPlace) : null;
  }, [selectedPlace, translatePlace]);

  // Aktualny przystanek na aktywnym szlaku, dystans GPS oraz wykrycie przybycia (< 40 m)
  const activeStopPlace =
    activeRoutePlaces[currentRouteStopIndex] || activeRoutePlaces[0] || null;

  const activeStopDistance = useMemo(() => {
    if (
      !userLocation ||
      !activeStopPlace?.location?.latitude ||
      !activeStopPlace?.location?.longitude
    ) {
      return null;
    }
    return getDistanceMeters(
      userLocation.latitude,
      userLocation.longitude,
      activeStopPlace.location.latitude,
      activeStopPlace.location.longitude
    );
  }, [userLocation, activeStopPlace]);

  const isAtActiveStop = activeStopDistance != null && activeStopDistance <= 40;
  const lastArrivedStopIdRef = useRef(null);

  useEffect(() => {
    if (activeRoutePlaces.length === 0 || !activeStopPlace) {
      lastArrivedStopIdRef.current = null;
      return;
    }
    if (isAtActiveStop && lastArrivedStopIdRef.current !== activeStopPlace.id) {
      lastArrivedStopIdRef.current = activeStopPlace.id;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } else if (!isAtActiveStop && lastArrivedStopIdRef.current === activeStopPlace.id) {
      lastArrivedStopIdRef.current = null;
    }
  }, [activeRoutePlaces.length, activeStopPlace, isAtActiveStop]);

  const handleActiveRouteStopPress = useCallback(() => {
    if (!activeStopPlace) return;
    Haptics.selectionAsync().catch(() => {});
    const rawTarget = PLACES.find((p) => p.id === activeStopPlace.id) || activeStopPlace;
    setSelectedPlace(rawTarget);
    if (rawTarget.location?.latitude && rawTarget.location?.longitude) {
      mapRef.current?.animateToRegion(
        {
          latitude: rawTarget.location.latitude - CAMERA_LAT_OFFSET,
          longitude: rawTarget.location.longitude,
          latitudeDelta: 0.006,
          longitudeDelta: 0.006,
        },
        reduceMotion ? 0 : 400
      );
    }
    navigation.navigate('CastleDetail', { placeId: rawTarget.id });
  }, [activeStopPlace, navigation, reduceMotion]);

  const activeRouteAccentFg =
    colorBlindMode && !isDarkMode ? '#FFFFFF' : colors.onPrimary || '#FFFFFF';

  const bottomNavOffset = 58 * scale + insets.bottom;
  const showBackButton = Boolean(
    initialPlaceId || (Array.isArray(initialRoutePlaces) && initialRoutePlaces.length > 0)
  );

  return (
    <View style={styles.container}>
      {/* Interaktywna mapa satelitarna (hybrid) */}
      <MapView
        ref={mapRef}
        style={styles.map}
        provider={PROVIDER_DEFAULT}
        initialRegion={{
          latitude:
            (selectedPlace?.location?.latitude ?? KOZUCHOW_COORDINATES.latitude) -
            CAMERA_LAT_OFFSET,
          longitude: selectedPlace?.location?.longitude ?? KOZUCHOW_COORDINATES.longitude,
          latitudeDelta: KOZUCHOW_COORDINATES.latitudeDelta,
          longitudeDelta: KOZUCHOW_COORDINATES.longitudeDelta,
        }}
        mapType="hybrid"
        userInterfaceStyle={isDarkMode ? 'dark' : 'light'}
        showsUserLocation={hasLocationPermission}
        showsMyLocationButton={false}
        showsCompass={true}
        loadingEnabled={true}
        toolbarEnabled={false}
      >
        {/* Ścieżka aktywnej trasy turystycznej (Polyline) */}
        {routeCoordinates.length > 1 && (
          <Polyline
            coordinates={routeCoordinates}
            strokeColor={isDarkMode ? '#38BDF8' : colorBlindMode ? '#0284C7' : colors.primary}
            strokeWidth={4 * scale}
          />
        )}

        {/* Pinezki wszystkich 12 zabytków z kanonicznymi ikonami kategorii */}
        {PLACES.map((rawPlace) => {
          const place = translatePlace(rawPlace);
          if (!place.location?.latitude || !place.location?.longitude) return null;

          const isSelected = selectedPlace?.id === place.id;
          const routeIndex = activeRouteIds.indexOf(place.id);
          const isStopInRoute = routeIndex !== -1;
          const markerFg =
            isStopInRoute && colorBlindMode && !isDarkMode
              ? '#FFFFFF'
              : colors.onPrimary || '#FFFFFF';

          return (
            <Marker
              key={`${place.id}_${routeIndex}_${isDarkMode ? 1 : 0}_${highContrast ? 1 : 0}_${colorBlindMode ? 1 : 0}`}
              coordinate={{
                latitude: place.location.latitude,
                longitude: place.location.longitude,
              }}
              onPress={() => handleMarkerPress(rawPlace)}
              tracksViewChanges={
                trackMarkerChanges && (isSelected || place.id === prevSelectedPlaceId)
              }
              tracksInfoWindowChanges={false}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel={`${place.title}, ${place.category}${
                isStopInRoute ? ` (${routeIndex + 1})` : ''
              }`}
              accessibilityState={{ selected: isSelected }}
            >
              <View
                style={[
                  styles.markerContainer,
                  {
                    backgroundColor: colors.primary,
                    borderColor: isDarkMode ? colors.white : '#FFFFFF',
                  },
                  isStopInRoute && {
                    backgroundColor: colorBlindMode ? '#0284C7' : isDarkMode ? '#38BDF8' : colors.primary,
                  },
                  isSelected && styles.markerContainerActive,
                  highContrast && [styles.highContrastMarker, { borderColor: hcBorderColor }],
                ]}
              >
                {isStopInRoute ? (
                  <Text style={[styles.markerRouteNumber, { color: markerFg }]}>
                    {routeIndex + 1}
                  </Text>
                ) : (
                  <Ionicons
                    name={getCategoryIconName(rawPlace.categoryId)}
                    size={16 * scale}
                    color={markerFg}
                  />
                )}
              </View>
            </Marker>
          );
        })}
      </MapView>

      {/* Górny nagłówek: Warunkowy przycisk wyjścia + Kreator tras + Pasek aktywnego szlaku */}
      <SafeAreaView style={styles.topHeaderContainer} edges={['top']} pointerEvents="box-none">
        <View style={styles.topBarRow} pointerEvents="box-none">
          {showBackButton ? (
            <CalmPressable
              style={[
                styles.headerCircleButton,
                { backgroundColor: colors.white, borderColor: colors.borderLight },
                highContrast && [styles.highContrastControlButton, { borderColor: hcBorderColor }],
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
          ) : (
            <View />
          )}

          <CalmPressable
            style={[
              styles.routeCreatorPill,
              {
                backgroundColor:
                  activeRoutePlaces.length > 0
                    ? colorBlindMode
                      ? '#0284C7'
                      : colors.primary
                    : colors.white,
                borderColor: colors.borderLight,
              },
              highContrast && [styles.highContrastControlButton, { borderColor: hcBorderColor }],
            ]}
            onPress={() => setRouteModalVisible(true)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel={
              activeRoutePlaces.length > 0
                ? `${t('map.activeRouteTitle')} (${activeRoutePlaces.length} ${t('map.routePts')})`
                : t('map.openRoutePlanner')
            }
          >
            <Ionicons
              name="trail-sign"
              size={18 * scale}
              color={activeRoutePlaces.length > 0 ? activeRouteAccentFg : colors.primary}
            />
            <Text
              style={[
                styles.routeCreatorText,
                { color: activeRoutePlaces.length > 0 ? activeRouteAccentFg : colors.textDark },
                { fontSize: getScaledFontSize(13 * scale) },
              ]}
              allowFontScaling={true}
            >
              {activeRoutePlaces.length > 0
                ? `${t('map.activeRouteTitle')} (${activeRoutePlaces.length} ${t('map.routePts')})`
                : t('map.openRoutePlanner')}
            </Text>
          </CalmPressable>
        </View>

        <ActiveRouteBanner
          activeStopPlace={activeStopPlace}
          currentStopIndex={currentRouteStopIndex}
          totalStops={activeRoutePlaces.length}
          activeStopDistance={activeStopDistance}
          isAtActiveStop={isAtActiveStop}
          onPressStop={handleActiveRouteStopPress}
          onPrevStop={handlePrevRouteStop}
          onNextStop={handleNextRouteStop}
          onShareRoute={handleShareActiveRoute}
          onEndRoute={handleEndRoute}
        />
      </SafeAreaView>

      {/* Pływająca kolumna po prawej: Żywy wskaźnik kierunku kompasu + Centrowanie GPS */}
      <View
        style={[
          styles.floatingActionsColumn,
          {
            bottom: bottomNavOffset + (currentPlace ? 112 * scale : 16 * scale),
          },
        ]}
        pointerEvents="box-none"
      >
        <CompassBadge
          targetBearing={targetBearing}
          cardinalDirection={cardinalDirection}
          arrowHeadingSV={arrowHeadingSV}
        />

        <CalmPressable
          style={[
            styles.floatingActionButton,
            styles.recenterActionButton,
            { backgroundColor: colors.white, borderColor: colors.borderLight },
            highContrast && [styles.highContrastControlButton, { borderColor: hcBorderColor }],
          ]}
          onPress={handleRecenter}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          accessible={true}
          accessibilityRole="button"
          accessibilityLabel={t('map.myLocation')}
        >
          <Ionicons
            name={hasLocationPermission ? 'locate' : 'locate-outline'}
            size={24 * scale}
            color={colors.primary}
          />
        </CalmPressable>
      </View>

      {/* Dolna karta wybranego zabytku (ponad BottomNavBar) */}
      {currentPlace && (
        <FadeInView
          style={[styles.bottomSheet, { bottom: bottomNavOffset + 10 * scale }]}
          duration={160}
        >
          <View
            style={[
              styles.placeCard,
              { backgroundColor: colors.white, borderColor: colors.borderLight },
              highContrast && [styles.highContrastCard, { borderColor: hcBorderColor }],
            ]}
          >
            <CalmPressable
              style={styles.placeCardMainTouch}
              targetScale={0.985}
              onPress={() =>
                navigation.navigate('CastleDetail', { placeId: currentPlace.id })
              }
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel={`${currentPlace.title}, ${currentPlace.category}${
                currentDistance != null ? `, ${formatDistance(currentDistance)}` : ''
              }${cardinalDirection ? `, ${cardinalDirection}` : ''}`}
            >
              <Image
                source={getImageSource(currentPlace.imageUri)}
                style={styles.cardImage}
                contentFit="cover"
                transition={200}
                cachePolicy="memory-disk"
                accessible={true}
                accessibilityRole="image"
                accessibilityLabel={currentPlace.title}
              />

              <View style={styles.cardDetails}>
                <View style={styles.badgeRow}>
                  <View
                    style={[
                      styles.badge,
                      { backgroundColor: colors.primaryLight },
                      highContrast && [styles.highContrastSmallBorder, { borderColor: hcBorderColor }],
                    ]}
                  >
                    <Text
                      style={[
                        styles.badgeText,
                        { color: colors.primary, fontSize: getScaledFontSize(10 * scale) },
                      ]}
                      allowFontScaling={true}
                    >
                      {currentPlace.category}
                    </Text>
                  </View>

                  {currentDistance != null && (
                    <View style={styles.distanceBadge}>
                      <Animated.View style={arrowAnimatedStyle}>
                        <Ionicons
                          name="navigate"
                          size={11 * scale}
                          color={colors.primary}
                        />
                      </Animated.View>
                      <Text
                        style={[
                          styles.distanceBadgeText,
                          { color: colors.textMuted, fontSize: getScaledFontSize(10 * scale) },
                        ]}
                        allowFontScaling={true}
                      >
                        {formatDistance(currentDistance)}
                        {cardinalDirection ? ` • ${cardinalDirection}` : ''}
                      </Text>
                    </View>
                  )}
                </View>

                <Text
                  style={[
                    styles.placeTitle,
                    { color: colors.textDark, fontSize: getScaledFontSize(15 * scale) },
                  ]}
                  numberOfLines={1}
                  allowFontScaling={true}
                >
                  {currentPlace.title}
                </Text>

                <Text
                  style={[
                    styles.placeAddress,
                    { color: colors.textMuted, fontSize: getScaledFontSize(12 * scale) },
                  ]}
                  numberOfLines={1}
                  allowFontScaling={true}
                >
                  {currentPlace.location?.address}
                </Text>
              </View>
            </CalmPressable>

            <View style={styles.cardRightActions}>
              {currentPlace.location?.latitude && currentPlace.location?.longitude && (
                <CalmPressable
                  style={[
                    styles.cardNavCircle,
                    { backgroundColor: colors.primary },
                    highContrast && [styles.highContrastSmallBorder, { borderColor: hcBorderColor }],
                  ]}
                  onPress={() =>
                    openExternalWalkingDirections(
                      currentPlace.location.latitude,
                      currentPlace.location.longitude,
                      currentPlace.title
                    )
                  }
                  hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                  accessible={true}
                  accessibilityRole="button"
                  accessibilityLabel={`${t('map.navigateExternal')}: ${currentPlace.title}`}
                >
                  <Ionicons name="walk-outline" size={20 * scale} color={colors.onPrimary || '#FFFFFF'} />
                </CalmPressable>
              )}
            </View>
          </View>
        </FadeInView>
      )}

      {/* Wspólny dolny pasek nawigacyjny */}
      <BottomNavBar activeTab="Map" navigation={navigation} />

      {/* Izolowany modal kreatora tras i gotowych szlaków AI */}
      <RoutePlannerModal
        visible={routeModalVisible}
        activeRouteIds={activeRouteIds}
        userLocation={userLocation}
        onClose={handleCloseRouteModal}
        onApplyRoute={applyRoute}
      />
    </View>
  );
}

const createStyles = (scale) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: '#0E0F14',
    },
    map: {
      width: '100%',
      height: '100%',
      ...StyleSheet.absoluteFillObject,
    },
    topHeaderContainer: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      paddingHorizontal: 16 * scale,
      paddingTop: Platform.OS === 'android' ? 12 * scale : 4 * scale,
      zIndex: 20,
    },
    topBarRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 8 * scale,
    },
    headerCircleButton: {
      width: 48 * scale,
      height: 48 * scale,
      minWidth: 48,
      minHeight: 48,
      borderRadius: 24 * scale,
      borderWidth: 1,
      justifyContent: 'center',
      alignItems: 'center',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
      shadowRadius: 5,
      elevation: 5,
    },
    highContrastControlButton: {
      borderWidth: 2,
    },
    routeCreatorPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8 * scale,
      borderWidth: 1,
      paddingHorizontal: 16 * scale,
      paddingVertical: 10 * scale,
      minHeight: 48 * scale,
      borderRadius: 24 * scale,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
      shadowRadius: 5,
      elevation: 5,
    },
    routeCreatorText: {
      fontWeight: '700',
    },
    floatingActionsColumn: {
      position: 'absolute',
      right: 16 * scale,
      alignItems: 'flex-end',
      gap: 10 * scale,
      zIndex: 15,
    },
    floatingActionButton: {
      borderRadius: 26 * scale,
      borderWidth: 1,
      justifyContent: 'center',
      alignItems: 'center',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.25,
      shadowRadius: 6,
      elevation: 6,
    },
    recenterActionButton: {
      width: 52 * scale,
      height: 52 * scale,
      minWidth: 52,
      minHeight: 52,
    },
    markerContainer: {
      width: 34 * scale,
      height: 34 * scale,
      borderRadius: 17 * scale,
      justifyContent: 'center',
      alignItems: 'center',
      borderWidth: 2.5,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.35,
      shadowRadius: 4,
      elevation: 5,
    },
    markerContainerActive: {
      transform: [{ scale: 1.25 }],
      borderColor: '#F59E0B',
      borderWidth: 3,
    },
    highContrastMarker: {
      borderWidth: 3,
    },
    markerRouteNumber: {
      color: '#FFFFFF',
      fontWeight: '900',
      fontSize: 14 * scale,
    },
    bottomSheet: {
      position: 'absolute',
      left: 16 * scale,
      right: 16 * scale,
      zIndex: 10,
    },
    placeCard: {
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: 20 * scale,
      borderWidth: 1,
      padding: 10 * scale,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.25,
      shadowRadius: 8,
      elevation: 6,
      minHeight: 88 * scale,
    },
    placeCardMainTouch: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
    },
    highContrastCard: {
      borderWidth: 2,
    },
    cardImage: {
      width: 72 * scale,
      height: 72 * scale,
      borderRadius: 14 * scale,
      backgroundColor: '#16171B',
    },
    cardDetails: {
      flex: 1,
      marginLeft: 12 * scale,
      marginRight: 6 * scale,
    },
    badgeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 6 * scale,
      marginBottom: 4 * scale,
    },
    badge: {
      paddingHorizontal: 8 * scale,
      paddingVertical: 2 * scale,
      borderRadius: 6 * scale,
      alignSelf: 'flex-start',
    },
    highContrastSmallBorder: {
      borderWidth: 1,
    },
    badgeText: {
      fontWeight: '700',
      textTransform: 'uppercase',
    },
    distanceBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3 * scale,
    },
    distanceBadgeText: {
      fontWeight: '700',
    },
    placeTitle: {
      fontWeight: '700',
      marginBottom: 2 * scale,
    },
    placeAddress: {
      fontWeight: '500',
    },
    cardRightActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6 * scale,
    },
    cardNavCircle: {
      width: 44 * scale,
      height: 44 * scale,
      minWidth: 44,
      minHeight: 44,
      borderRadius: 22 * scale,
      justifyContent: 'center',
      alignItems: 'center',
    },
  });
