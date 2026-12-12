// src/components/CalmPressable.js
import React, { useEffect } from 'react';
import { Pressable } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSpring,
  Easing,
} from 'react-native-reanimated';
import { useAccessibility } from '../context/AccessibilityContext';

/**
 * Komponent dotykowy z bezpiecznym dla błędnika mikro-odklikiem dotykowym (Calm Pressable).
 *
 * Filozofia Universal Motion Design (WCAG 2.1 - Kryterium 2.3.3):
 * - Animacja skali w 100% na wątku UI przez Worklets (`react-native-reanimated`),
 *   dzięki czemu reakcja na dotyk jest natychmiastowa nawet przy obciążeniu wątku JS.
 * - Na naciśnięcie: delikatne, fizyczne ugięcie (~2.8%, scale: 0.972) bez przemieszczania X/Y.
 * - Na zwolnienie: miękki powrót do skali 1.0 za pomocą łagodnej sprężyny.
 * - Jeśli włączony jest tryb redukcji ruchu (reduceMotion): animacja wyłączona (skala 1.0).
 *
 * @param {object} props - Właściwości komponentu (onPress, style, children, hitSlop, itp.)
 */
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export default function CalmPressable({
  children,
  style,
  onPress,
  onPressIn,
  onPressOut,
  disabled = false,
  targetScale = 0.972,
  hitSlop = { top: 8, bottom: 8, left: 8, right: 8 },
  accessible = true,
  accessibilityRole = 'button',
  accessibilityLabel,
  accessibilityHint,
  accessibilityState,
  testID,
}) {
  const { reduceMotion } = useAccessibility();
  const scaleSV = useSharedValue(1);
  const reduceMotionSV = useSharedValue(reduceMotion);

  useEffect(() => {
    reduceMotionSV.value = reduceMotion;
    if (reduceMotion) {
      scaleSV.value = 1;
    }
  }, [reduceMotion, reduceMotionSV, scaleSV]);

  const animatedStyle = useAnimatedStyle(() => {
    if (reduceMotionSV.value) {
      return { transform: [{ scale: 1 }] };
    }
    return {
      transform: [{ scale: scaleSV.value }],
    };
  });

  const handlePressIn = (event) => {
    if (!disabled && !reduceMotion) {
      scaleSV.value = withTiming(targetScale, {
        duration: 85,
        easing: Easing.out(Easing.quad),
      });
    }
    onPressIn?.(event);
  };

  const handlePressOut = (event) => {
    if (!disabled && !reduceMotion) {
      scaleSV.value = withSpring(1, {
        damping: 16,
        stiffness: 220,
        mass: 0.7,
      });
    }
    onPressOut?.(event);
  };

  return (
    <AnimatedPressable
      onPress={disabled ? undefined : onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={disabled}
      hitSlop={hitSlop}
      accessible={accessible}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={accessibilityState}
      testID={testID}
      style={[
        style,
        animatedStyle,
        disabled && { opacity: 0.5 },
      ]}
    >
      {children}
    </AnimatedPressable>
  );
}
