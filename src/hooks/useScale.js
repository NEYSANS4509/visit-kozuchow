// src/hooks/useScale.js
import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';

/**
 * Bazowa szerokość ekranu makiety w Figma (w punktach logicznych).
 * Wszystkie wymiary są proporcjonalnie skalowane względem tej wartości.
 */
const FIGMA_WIDTH = 390;

/**
 * Bezpieczne granice współczynnika skalowania:
 * - MIN_SCALE (0.85): zapobiega nadmiernemu zmniejszeniu na wąskich ekranach
 * - MAX_SCALE (1.25): chroni przed rozsadzeniem interfejsu i gigantycznymi fontami na tabletach / iPadach
 */
const MIN_SCALE = 0.85;
const MAX_SCALE = 1.25;

/**
 * Hook obliczający współczynnik skalowania interfejsu na podstawie bieżącej szerokości ekranu
 * z bezpiecznym ograniczeniem (clamping) dla tabletów i dużych wyświetlaczy.
 *
 * @returns {{ scale: number, windowWidth: number, windowHeight: number, isTablet: boolean }}
 * - scale: ograniczony współczynnik proporcji (od 0.85 do 1.25)
 * - windowWidth: aktualna szerokość okna
 * - windowHeight: aktualna wysokość okna
 * - isTablet: flaga informująca o szerokim ekranie (>= 768 dp)
 */
export function useScale() {
  const { width, height } = useWindowDimensions();
  const rawScale = width / FIGMA_WIDTH;
  const scale = Math.min(Math.max(rawScale, MIN_SCALE), MAX_SCALE);
  const isTablet = width >= 768;

  return { scale, windowWidth: width, windowHeight: height, isTablet };
}

/**
 * Hook generujący i memoizujący dynamiczne style ze skalowaniem.
 * Przelicza style tylko w przypadku zmiany wymiarów ekranu lub funkcji fabryki.
 *
 * @param {Function} createStyles - Funkcja tworząca arkusz stylów przyjmująca (scale, windowHeight, windowWidth)
 * @returns {{ scale: number, styles: object, windowWidth: number, windowHeight: number, isTablet: boolean }}
 */
export function useScaledStyles(createStyles) {
  const { scale, windowWidth, windowHeight, isTablet } = useScale();
  const styles = useMemo(
    () => createStyles(scale, windowHeight, windowWidth),
    [scale, windowHeight, windowWidth, createStyles]
  );

  return { scale, styles, windowWidth, windowHeight, isTablet };
}
