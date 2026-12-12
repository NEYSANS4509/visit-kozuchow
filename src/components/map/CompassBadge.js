// src/components/map/CompassBadge.js
import React, { memo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useAccessibility } from '../../context/AccessibilityContext';
import { useLanguage } from '../../context/LanguageContext';
import { useScaledStyles } from '../../hooks/useScale';

/**
 * Izolowany wskaźnik kierunku kompasu napędzany bezpośrednio przez SharedValue (Reanimated).
 * Obraca strzałkę całkowicie w wątku UI bez wywoływania re-renderów MapScreen przy ruchu telefonu.
 */
const CompassBadge = memo(function CompassBadge({
  targetBearing,
  cardinalDirection,
  arrowHeadingSV,
}) {
  const { scale, styles } = useScaledStyles(createStyles);
  const { colors, highContrast, getScaledFontSize } = useAccessibility();
  const { t } = useLanguage();
  const hcBorderColor = colors.highContrastBorder || colors.borderLight;

  const arrowAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${arrowHeadingSV.value}deg` }],
  }));

  if (targetBearing == null) return null;

  return (
    <View
      style={[
        styles.compassPill,
        { backgroundColor: colors.white, borderColor: colors.borderLight },
        highContrast && [styles.highContrastControlButton, { borderColor: hcBorderColor }],
      ]}
      accessible={true}
      accessibilityRole="text"
      accessibilityLabel={t('map.compassBearing', {
        dir: cardinalDirection,
        deg: Math.round(targetBearing),
      })}
    >
      <Animated.View style={arrowAnimatedStyle}>
        <Ionicons name="navigate" size={15 * scale} color={colors.primary} />
      </Animated.View>
      <Text
        style={[
          styles.compassPillText,
          { color: colors.textDark, fontSize: getScaledFontSize(11 * scale) },
        ]}
        allowFontScaling={true}
      >
        {cardinalDirection}
      </Text>
    </View>
  );
});

export default CompassBadge;

const createStyles = (scale) =>
  StyleSheet.create({
    compassPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5 * scale,
      paddingHorizontal: 11 * scale,
      paddingVertical: 7 * scale,
      borderRadius: 18 * scale,
      borderWidth: 1,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.22,
      shadowRadius: 4,
      elevation: 5,
    },
    highContrastControlButton: {
      borderWidth: 2,
    },
    compassPillText: {
      fontWeight: '800',
      letterSpacing: 0.4,
    },
  });
