// src/components/FadeInView.js
import React, { useEffect } from 'react';
import Animated, {
  Easing,
  useSharedValue,
  useAnimatedStyle,
  withDelay,
  withTiming,
  cancelAnimation,
} from 'react-native-reanimated';
import { useAccessibility } from '../context/AccessibilityContext';

/**
 * Spokojny komponent pojawiania się elementów w interfejsie (Fade-In) działający na wątku UI (Reanimated).
 *
 * Filozofia Calm Motion:
 * - Płynna zmiana samej przezroczystości (opacity: 0 -> 1) w ciągu 180 ms bez angażowania wątku JS.
 * - Brak ruchu w przestrzeni (brak złudzenia lotu) — bezpieczny dla osób z kinetozą.
 * - Jeśli włączony jest tryb redukcji ruchu (reduceMotion): renderowanie natychmiastowe z pełną widocznością.
 *
 * @param {object} props - Właściwości (children, style, duration, delay)
 */
export default function FadeInView({
  children,
  style,
  duration = 180,
  delay = 0,
}) {
  const { reduceMotion } = useAccessibility();
  const opacitySV = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) {
      cancelAnimation(opacitySV);
      opacitySV.value = 1;
      return;
    }

    const timing = withTiming(1, {
      duration,
      easing: Easing.out(Easing.cubic),
    });
    opacitySV.value = delay > 0 ? withDelay(delay, timing) : timing;

    return () => {
      cancelAnimation(opacitySV);
    };
  }, [reduceMotion, duration, delay, opacitySV]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacitySV.value,
  }));

  return (
    <Animated.View style={[style, animatedStyle]}>
      {children}
    </Animated.View>
  );
}
