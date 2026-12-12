// src/screens/WelcomeScreen.js
import React, { useEffect, useRef, useCallback } from 'react';
import {
  View,
  StyleSheet,
  StatusBar,
  TouchableWithoutFeedback,
} from 'react-native';
import Animated, {
  Easing,
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSpring,
  withDelay,
  cancelAnimation,
  runOnJS,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAccessibility } from '../context/AccessibilityContext';
import { useLanguage } from '../context/LanguageContext';
import { useScaledStyles } from '../hooks/useScale';

/**
 * Ekran powitalny aplikacji Visit Kożuchów.
 * Prezentuje zwięzłą, szybką animację wejścia w pełni w wątku UI (Reanimated Worklets)
 * oraz respektuje wybraną w aplikacji opcję Reduce Motion i aktualny język interfejsu.
 *
 * @param {object} navigation - Obiekt nawigacji React Navigation
 */
export default function WelcomeScreen({ navigation }) {
  const { styles } = useScaledStyles(createStyles);
  const { reduceMotion } = useAccessibility();
  const { t } = useLanguage();

  const hasNavigatedRef = useRef(false);
  const screenOpacity = useSharedValue(1);
  const pinOpacity = useSharedValue(reduceMotion ? 1 : 0);
  const pinTranslateY = useSharedValue(reduceMotion ? 0 : -20);
  const pinScale = useSharedValue(reduceMotion ? 1 : 0.9);
  const textOpacity = useSharedValue(reduceMotion ? 1 : 0);
  const textTranslateY = useSharedValue(reduceMotion ? 0 : 16);

  const navigateToExplore = useCallback(() => {
    if (typeof navigation.isFocused === 'function' && !navigation.isFocused()) return;
    navigation.replace('Explore');
  }, [navigation]);

  const proceedToApp = useCallback(() => {
    if (hasNavigatedRef.current) return;
    hasNavigatedRef.current = true;

    if (reduceMotion) {
      navigateToExplore();
      return;
    }

    screenOpacity.value = withTiming(
      0,
      { duration: 150, easing: Easing.out(Easing.quad) },
      (finished) => {
        'worklet';
        if (finished) {
          runOnJS(navigateToExplore)();
        }
      }
    );
  }, [navigateToExplore, reduceMotion, screenOpacity]);

  useEffect(() => {
    let isMounted = true;
    let exitTimer = null;

    if (reduceMotion) {
      pinOpacity.value = 1;
      pinTranslateY.value = 0;
      pinScale.value = 1;
      textOpacity.value = 1;
      textTranslateY.value = 0;
      exitTimer = setTimeout(() => {
        if (isMounted) proceedToApp();
      }, 120);
    } else {
      const springConfig = { damping: 14, stiffness: 160, mass: 0.8 };

      pinOpacity.value = withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) });
      pinTranslateY.value = withSpring(0, springConfig);
      pinScale.value = withSpring(1, springConfig);

      textOpacity.value = withDelay(
        60,
        withTiming(1, { duration: 240, easing: Easing.out(Easing.cubic) })
      );
      textTranslateY.value = withSpring(0, springConfig);

      exitTimer = setTimeout(() => {
        if (isMounted) proceedToApp();
      }, 480);
    }

    return () => {
      isMounted = false;
      if (exitTimer) clearTimeout(exitTimer);
      cancelAnimation(screenOpacity);
      cancelAnimation(pinOpacity);
      cancelAnimation(pinTranslateY);
      cancelAnimation(pinScale);
      cancelAnimation(textOpacity);
      cancelAnimation(textTranslateY);
    };
  }, [
    pinOpacity,
    pinScale,
    pinTranslateY,
    proceedToApp,
    reduceMotion,
    screenOpacity,
    textOpacity,
    textTranslateY,
  ]);

  const containerAnimatedStyle = useAnimatedStyle(() => ({
    opacity: screenOpacity.value,
  }));

  const pinAnimatedStyle = useAnimatedStyle(() => ({
    opacity: pinOpacity.value,
    transform: [{ translateY: pinTranslateY.value }, { scale: pinScale.value }],
  }));

  const textAnimatedStyle = useAnimatedStyle(() => ({
    opacity: textOpacity.value,
    transform: [{ translateY: textTranslateY.value }],
  }));

  return (
    <TouchableWithoutFeedback onPress={proceedToApp} accessible={false}>
      <Animated.View style={[styles.container, containerAnimatedStyle]}>
        <StatusBar barStyle="light-content" backgroundColor="#0D6EFD" translucent />

        <SafeAreaView style={styles.safeArea}>
          <View style={styles.logoGroup}>
            <Animated.Image
              source={require('../../assets/1.png')}
              style={[styles.pinImage, pinAnimatedStyle]}
              resizeMode="contain"
              accessible={true}
              accessibilityRole="image"
              accessibilityLabel={t('welcome.castleIllustration')}
            />

            <Animated.Image
              source={require('../../assets/2.png')}
              style={[styles.textImage, textAnimatedStyle]}
              resizeMode="contain"
              accessible={true}
              accessibilityRole="image"
              accessibilityLabel={t('common.appName')}
            />
          </View>
        </SafeAreaView>
      </Animated.View>
    </TouchableWithoutFeedback>
  );
}

const createStyles = (scale) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: '#0D6EFD',
      justifyContent: 'center',
      alignItems: 'center',
    },
    safeArea: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      width: '100%',
    },
    logoGroup: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    pinImage: {
      width: 175 * scale,
      height: 195 * scale,
      marginBottom: -12 * scale,
    },
    textImage: {
      width: 250 * scale,
      height: 110 * scale,
    },
  });
