// src/components/ErrorBoundary.js
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useAccessibility } from '../context/AccessibilityContext';
import { useLanguage } from '../context/LanguageContext';

/**
 * Ekran awaryjny wyświetlany zamiast białego ekranu, gdy dowolny ekran rzuci wyjątek podczas renderowania.
 * Korzysta z kontekstów motywu i języka, dlatego ErrorBoundary musi znajdować się wewnątrz ich dostawców.
 */
function ErrorFallback({ onRetry }) {
  const { colors, getScaledFontSize } = useAccessibility();
  const { t } = useLanguage();

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.backgroundLight }]}>
      <View style={styles.content}>
        <Ionicons name="alert-circle-outline" size={64} color={colors.primary} />
        <Text
          style={[styles.title, { color: colors.textDark, fontSize: getScaledFontSize(20) }]}
          accessibilityRole="header"
          allowFontScaling={true}
        >
          {t('errorBoundary.title')}
        </Text>
        <Text
          style={[styles.message, { color: colors.textMuted, fontSize: getScaledFontSize(14) }]}
          allowFontScaling={true}
        >
          {t('errorBoundary.message')}
        </Text>
        <TouchableOpacity
          style={[styles.button, { backgroundColor: colors.primary }]}
          onPress={onRetry}
          activeOpacity={0.8}
          accessible={true}
          accessibilityRole="button"
          accessibilityLabel={t('errorBoundary.retry')}
        >
          <Text
            style={[
              styles.buttonText,
              { color: colors.onPrimary || '#FFFFFF', fontSize: getScaledFontSize(15) },
            ]}
            allowFontScaling={true}
          >
            {t('errorBoundary.retry')}
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

/**
 * Granica błędów React: przechwytuje wyjątki renderowania w drzewie potomnym
 * i pokazuje ekran awaryjny z możliwością ponownego zamontowania nawigacji.
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, resetKey: 0 };
    this.handleRetry = this.handleRetry.bind(this);
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    if (typeof __DEV__ !== 'undefined' && __DEV__) {
      console.error('[ErrorBoundary]', error, info?.componentStack);
    }
  }

  handleRetry() {
    // Nowy klucz wymusza świeże zamontowanie drzewa (np. nawigatora od ekranu startowego)
    this.setState((prev) => ({ hasError: false, resetKey: prev.resetKey + 1 }));
  }

  render() {
    if (this.state.hasError) {
      return <ErrorFallback onRetry={this.handleRetry} />;
    }
    return <React.Fragment key={this.state.resetKey}>{this.props.children}</React.Fragment>;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 14,
  },
  title: {
    fontWeight: '700',
    textAlign: 'center',
  },
  message: {
    textAlign: 'center',
    lineHeight: 21,
  },
  button: {
    marginTop: 10,
    minHeight: 48,
    minWidth: 180,
    paddingHorizontal: 24,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    fontWeight: '700',
  },
});
