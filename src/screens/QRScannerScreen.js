// src/screens/QRScannerScreen.js
import React, { useState, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  AccessibilityInfo,
  ActivityIndicator,
  Alert,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { placesService } from '../services/placesService';
import { useAccessibility } from '../context/AccessibilityContext';
import { useLanguage } from '../context/LanguageContext';
import { useScaledStyles } from '../hooks/useScale';
import BottomNavBar from '../components/BottomNavBar';

const BARCODE_SETTINGS = {
  barcodeTypes: ['qr'],
};

/**
 * Przykładowe kody tabliczek QR w Kożuchowie ułatwiające szybkie testowanie
 * oraz korzystanie z aplikacji bez dostępu do kamery (np. emulator QEMU / ułatwienia dostępu).
 */
const SAMPLE_QR_CODES = ['KZ-01-PLACE', 'KZ-01-ROOM', 'KZ-04-PLACE', 'KZ-08-PLACE'];

/**
 * Ekran skanera kodów QR (QRScannerScreen).
 * Spełnia standardy dostępności WCAG 2.1 AA:
 * - Przyciski dotykowe o wymiarach min. 48x48 dp (Touch Target)
 * - Ręczne wpisywanie kodu QR z klawiatury (alternatywa dla osób z dysfunkcją motoryczną oraz emulatorów)
 * - Zintegrowany dolny pasek nawigacyjny (BottomNavBar)
 * - Komunikaty głosowe dla czytników ekranu (announceForAccessibility).
 *
 * @param {object} navigation - Obiekt nawigacji React Navigation
 */
export default function QRScannerScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { scale, styles, windowWidth, windowHeight } = useScaledStyles(createStyles);
  const { colors, highContrast, reduceMotion, getScaledFontSize } = useAccessibility();
  const { t } = useLanguage();

  const [permission, requestPermission] = useCameraPermissions();
  const [torchEnabled, setTorchEnabled] = useState(false);
  const [manualModalVisible, setManualModalVisible] = useState(false);
  const [manualCodeInput, setManualCodeInput] = useState('');

  // Natychmiastowa flaga blokująca wielokrotne wywołanie skanowania
  const isScanningRef = useRef(false);

  // Native Stack trzyma ten ekran w pamięci po przejściu dalej, więc aparat
  // montujemy tylko wtedy, gdy ekran jest widoczny (bateria, nagrzewanie, wskaźnik aparatu).
  const isFocused = useIsFocused();

  // Resetowanie flagi skanera przy każdym powrocie na ekran oraz gaszenie latarki przy wyjściu
  useFocusEffect(
    useCallback(() => {
      isScanningRef.current = false;
      return () => {
        setTorchEnabled(false);
      };
    }, [])
  );

  // Wspólna logika rozpoznawania kodu QR (zarówno z aparatu, jak i ręcznego formularza)
  const resolveAndOpenQrCode = useCallback(
    (rawCode, fromManualInput = false) => {
      const raw = String(rawCode || '')
        .replace(/[\u0000-\u001F\u007F]/g, '')
        .trim()
        .slice(0, 256);
      if (!raw) return;

      const foundPlace = placesService.resolvePlaceFromStringSync(raw);

      if (foundPlace) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        AccessibilityInfo.announceForAccessibility(t('qr.scanSuccess'));
        if (fromManualInput) {
          setManualModalVisible(false);
          setManualCodeInput('');
        }
        navigation.navigate('CastleDetail', {
          placeId: foundPlace.id,
          placeData: foundPlace,
        });
      } else {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
        Alert.alert(t('common.error'), `${t('qr.scanFailed')}\n("${raw}")`, [
          {
            text: t('common.close'),
            onPress: () => {
              isScanningRef.current = false;
            },
          },
        ]);
      }
    },
    [navigation, t]
  );

  // Obsługa odczytanego kodu QR z kamery
  const handleBarcodeScanned = ({ data }) => {
    if (isScanningRef.current || manualModalVisible || !data) return;
    isScanningRef.current = true;
    resolveAndOpenQrCode(data, false);
  };

  // Zatwierdzenie ręcznie wpisanego kodu QR
  const handleManualSubmit = (overrideCode) => {
    const targetCode = (overrideCode || manualCodeInput).trim();
    if (!targetCode) return;
    resolveAndOpenQrCode(targetCode, true);
  };

  // Okno modalne ręcznego wpisywania kodu tabliczki QR
  const renderManualEntryModal = () => (
    <Modal
      visible={manualModalVisible}
      transparent={true}
      animationType={reduceMotion ? 'none' : 'fade'}
      onRequestClose={() => setManualModalVisible(false)}
    >
      <KeyboardAvoidingView
        style={styles.modalBackdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View
          style={[
            styles.modalCard,
            { backgroundColor: colors.white, borderColor: colors.borderLight },
            highContrast && [
              styles.highContrastCard,
              { borderColor: colors.highContrastBorder || colors.borderLight },
            ],
          ]}
        >
          <View style={styles.modalHeaderRow}>
            <Text
              style={[
                styles.modalTitle,
                { color: colors.textDark, fontSize: getScaledFontSize(18 * scale) },
              ]}
              accessibilityRole="header"
              allowFontScaling={true}
            >
              {t('qr.manualTitle')}
            </Text>
            <TouchableOpacity
              onPress={() => setManualModalVisible(false)}
              style={styles.modalCloseBtn}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
            >
              <Ionicons name="close" size={24 * scale} color={colors.textDark} />
            </TouchableOpacity>
          </View>

          <Text
            style={[
              styles.modalDesc,
              { color: colors.textSecondary, fontSize: getScaledFontSize(13 * scale) },
            ]}
            allowFontScaling={true}
          >
            {t('qr.manualDesc')}
          </Text>

          <TextInput
            style={[
              styles.manualInput,
              {
                backgroundColor: colors.surfaceMuted,
                color: colors.textDark,
                borderColor: colors.borderLight,
                fontSize: getScaledFontSize(15 * scale),
              },
            ]}
            placeholder={t('qr.manualPlaceholder')}
            placeholderTextColor={colors.textMuted}
            value={manualCodeInput}
            onChangeText={setManualCodeInput}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={32}
            returnKeyType="go"
            onSubmitEditing={() => handleManualSubmit()}
            allowFontScaling={true}
            accessible={true}
            accessibilityLabel={t('qr.manualTitle')}
          />

          {/* Szybkie przyciski przykładowych kodów QR */}
          <View style={styles.sampleChipsRow}>
            {SAMPLE_QR_CODES.map((sample) => (
              <TouchableOpacity
                key={sample}
                style={[
                  styles.sampleChip,
                  { backgroundColor: colors.primaryLight, borderColor: colors.primary },
                ]}
                onPress={() => handleManualSubmit(sample)}
                activeOpacity={0.75}
                accessible={true}
                accessibilityRole="button"
                accessibilityLabel={sample}
              >
                <Ionicons name="qr-code-outline" size={13 * scale} color={colors.primary} />
                <Text
                  style={[
                    styles.sampleChipText,
                    { color: colors.primary, fontSize: getScaledFontSize(12 * scale) },
                  ]}
                  allowFontScaling={true}
                >
                  {sample}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <TouchableOpacity
            style={[
              styles.manualSubmitBtn,
              { backgroundColor: colors.primary },
              !manualCodeInput.trim() && styles.manualSubmitBtnDisabled,
            ]}
            disabled={!manualCodeInput.trim()}
            onPress={() => handleManualSubmit()}
            activeOpacity={0.85}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel={t('qr.manualSubmit')}
            accessibilityState={{ disabled: !manualCodeInput.trim() }}
          >
            <Ionicons name="open-outline" size={18 * scale} color={colors.onPrimary || '#FFFFFF'} />
            <Text
              style={[
                styles.manualSubmitBtnText,
                { color: colors.onPrimary || '#FFFFFF', fontSize: getScaledFontSize(15 * scale) },
              ]}
              allowFontScaling={true}
            >
              {t('qr.manualSubmit')}
            </Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );

  if (!permission) {
    return (
      <View
        style={[styles.centerContainer, { backgroundColor: colors.white }]}
        accessible={true}
        accessibilityRole="progressbar"
        accessibilityLabel={t('qr.checkingPermissions')}
      >
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <SafeAreaView
        style={[
          styles.centerContainer,
          { backgroundColor: colors.backgroundLight, paddingBottom: 70 * scale + insets.bottom },
        ]}
        edges={['top']}
      >
        <Ionicons name="camera-outline" size={64 * scale} color={colors.primary} />
        <Text
          style={[
            styles.permissionTitle,
            { color: colors.textDark, fontSize: getScaledFontSize(20 * scale) },
          ]}
          allowFontScaling={true}
        >
          {t('qr.title')}
        </Text>
        <Text
          style={[
            styles.permissionMessage,
            { color: colors.textMuted, fontSize: getScaledFontSize(14 * scale) },
          ]}
          allowFontScaling={true}
        >
          {t('qr.cameraPermission')}
        </Text>

        <TouchableOpacity
          style={[styles.permissionButton, { backgroundColor: colors.primary }]}
          activeOpacity={0.8}
          onPress={requestPermission}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          accessible={true}
          accessibilityRole="button"
          accessibilityLabel={t('qr.grantPermission')}
        >
          <Text
            style={[
              styles.permissionButtonText,
              { color: colors.onPrimary || '#FFFFFF', fontSize: getScaledFontSize(15 * scale) },
            ]}
            allowFontScaling={true}
          >
            {t('qr.grantPermission')}
          </Text>
        </TouchableOpacity>

        {/* Ręczne wpisanie kodu działa również bez uprawnień do aparatu (np. w emulatorze) */}
        <TouchableOpacity
          style={[
            styles.manualFallbackButton,
            { backgroundColor: colors.white, borderColor: colors.primary },
          ]}
          activeOpacity={0.8}
          onPress={() => setManualModalVisible(true)}
          accessible={true}
          accessibilityRole="button"
          accessibilityLabel={t('qr.manualEntryBtn')}
        >
          <Ionicons name="keypad-outline" size={18 * scale} color={colors.primary} />
          <Text
            style={[
              styles.manualFallbackButtonText,
              { color: colors.primary, fontSize: getScaledFontSize(14 * scale) },
            ]}
            allowFontScaling={true}
          >
            {t('qr.manualEntryBtn')}
          </Text>
        </TouchableOpacity>

        {renderManualEntryModal()}
        <BottomNavBar activeTab="QRScanner" navigation={navigation} />
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.container}>
      {/* Warstwa 1: Natywny podgląd kamery na pełnym ekranie */}
      {isFocused ? (
        <CameraView
          style={[styles.cameraLayer, { width: windowWidth, height: windowHeight }]}
          facing="back"
          enableTorch={torchEnabled}
          barcodeScannerSettings={BARCODE_SETTINGS}
          onBarcodeScanned={handleBarcodeScanned}
        />
      ) : (
        <View
          style={[
            styles.cameraLayer,
            { width: windowWidth, height: windowHeight, backgroundColor: '#000000' },
          ]}
        />
      )}

      {/* Warstwa 2: Nakładka interfejsu użytkownika na widok kamery */}
      <SafeAreaView
        style={[
          styles.uiOverlay,
          {
            width: windowWidth,
            height: windowHeight,
            paddingBottom: 74 * scale + insets.bottom,
          },
        ]}
        edges={['top']}
        pointerEvents="box-none"
      >
        {/* Górny pasek: tytuł oraz przełącznik latarki (min. 48x48) */}
        <View style={styles.topBar} pointerEvents="box-none">
          <View style={styles.topBarSpacer} />

          <Text
            style={[
              styles.headerTitle,
              { fontSize: getScaledFontSize(18 * scale) },
            ]}
            accessible={true}
            accessibilityRole="header"
            allowFontScaling={true}
          >
            {t('nav.qr')}
          </Text>

          <TouchableOpacity
            style={[styles.iconButton, torchEnabled && styles.iconButtonActive]}
            activeOpacity={0.7}
            onPress={() => setTorchEnabled((prev) => !prev)}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel={torchEnabled ? t('qr.torchOn') : t('qr.torchOff')}
            accessibilityState={{ checked: torchEnabled }}
          >
            <Ionicons
              name={torchEnabled ? 'flash' : 'flash-outline'}
              size={22 * scale}
              color={torchEnabled ? '#FFD60A' : '#FFFFFF'}
            />
          </TouchableOpacity>
        </View>

        {/* Ramka celownika wycentrowana na środku ekranu */}
        <View style={styles.targetWrapper} pointerEvents="none">
          <View
            style={[
              styles.targetFrame,
              { width: 240 * scale, height: 240 * scale },
            ]}
          >
            <View
              style={[
                styles.corner,
                styles.topLeft,
                { borderColor: colors.primary },
                highContrast && styles.highContrastCorner,
              ]}
            />
            <View
              style={[
                styles.corner,
                styles.topRight,
                { borderColor: colors.primary },
                highContrast && styles.highContrastCorner,
              ]}
            />
            <View
              style={[
                styles.corner,
                styles.bottomLeft,
                { borderColor: colors.primary },
                highContrast && styles.highContrastCorner,
              ]}
            />
            <View
              style={[
                styles.corner,
                styles.bottomRight,
                { borderColor: colors.primary },
                highContrast && styles.highContrastCorner,
              ]}
            />
          </View>
          <Text
            style={[
              styles.hintText,
              { fontSize: getScaledFontSize(14 * scale) },
            ]}
            allowFontScaling={true}
          >
            {t('qr.subtitle')}
          </Text>
        </View>

        {/* Przycisk ręcznego wpisania kodu QR z tabliczki (WCAG 2.1 AA) */}
        <TouchableOpacity
          style={[
            styles.manualCameraPill,
            highContrast && styles.highContrastCorner,
          ]}
          activeOpacity={0.8}
          onPress={() => setManualModalVisible(true)}
          accessible={true}
          accessibilityRole="button"
          accessibilityLabel={t('qr.manualEntryBtn')}
        >
          <Ionicons name="keypad-outline" size={18 * scale} color="#FFFFFF" />
          <Text
            style={[
              styles.manualCameraPillText,
              { fontSize: getScaledFontSize(13 * scale) },
            ]}
            allowFontScaling={true}
          >
            {t('qr.manualEntryBtn')}
          </Text>
        </TouchableOpacity>
      </SafeAreaView>

      {renderManualEntryModal()}
      <BottomNavBar activeTab="QRScanner" navigation={navigation} />
    </View>
  );
}

const createStyles = (scale) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: '#000000',
    },
    cameraLayer: {
      position: 'absolute',
      top: 0,
      left: 0,
    },
    uiOverlay: {
      position: 'absolute',
      top: 0,
      left: 0,
      zIndex: 10,
      elevation: 10,
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: 20 * scale,
    },
    topBar: {
      width: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingTop: 8 * scale,
    },
    topBarSpacer: {
      width: 48 * scale,
      height: 48 * scale,
    },
    iconButton: {
      width: 48 * scale,
      height: 48 * scale,
      minWidth: 48,
      minHeight: 48,
      borderRadius: 24 * scale,
      backgroundColor: 'rgba(0, 0, 0, 0.55)',
      borderWidth: 1 * scale,
      borderColor: 'rgba(255, 255, 255, 0.3)',
      justifyContent: 'center',
      alignItems: 'center',
    },
    iconButtonActive: {
      backgroundColor: 'rgba(0, 0, 0, 0.8)',
      borderColor: '#FFD60A',
    },
    headerTitle: {
      fontWeight: '700',
      color: '#FFFFFF',
      textShadowColor: 'rgba(0, 0, 0, 0.8)',
      textShadowOffset: { width: 0, height: 1 },
      textShadowRadius: 3,
    },
    targetWrapper: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    targetFrame: {
      position: 'relative',
      backgroundColor: 'transparent',
    },
    corner: {
      position: 'absolute',
      width: 36 * scale,
      height: 36 * scale,
    },
    highContrastCorner: {
      borderColor: '#FFFFFF',
      borderWidth: 3,
    },
    topLeft: {
      top: 0,
      left: 0,
      borderTopWidth: 4 * scale,
      borderLeftWidth: 4 * scale,
      borderTopLeftRadius: 14 * scale,
    },
    topRight: {
      top: 0,
      right: 0,
      borderTopWidth: 4 * scale,
      borderRightWidth: 4 * scale,
      borderTopRightRadius: 14 * scale,
    },
    bottomLeft: {
      bottom: 0,
      left: 0,
      borderBottomWidth: 4 * scale,
      borderLeftWidth: 4 * scale,
      borderBottomLeftRadius: 14 * scale,
    },
    bottomRight: {
      bottom: 0,
      right: 0,
      borderBottomWidth: 4 * scale,
      borderRightWidth: 4 * scale,
      borderBottomRightRadius: 14 * scale,
    },
    hintText: {
      marginTop: 18 * scale,
      color: '#FFFFFF',
      textAlign: 'center',
      width: 280 * scale,
      lineHeight: 20 * scale,
      fontWeight: '600',
      textShadowColor: 'rgba(0, 0, 0, 0.9)',
      textShadowOffset: { width: 0, height: 1 },
      textShadowRadius: 4,
    },
    manualCameraPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8 * scale,
      paddingHorizontal: 18 * scale,
      paddingVertical: 12 * scale,
      minHeight: 48,
      borderRadius: 24 * scale,
      backgroundColor: 'rgba(15, 23, 42, 0.78)',
      borderWidth: 1,
      borderColor: 'rgba(255, 255, 255, 0.35)',
    },
    manualCameraPillText: {
      color: '#FFFFFF',
      fontWeight: '700',
    },
    centerContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 28 * scale,
    },
    permissionTitle: {
      fontWeight: '700',
      marginTop: 20 * scale,
      marginBottom: 10 * scale,
      textAlign: 'center',
    },
    permissionMessage: {
      textAlign: 'center',
      lineHeight: 22 * scale,
      marginBottom: 24 * scale,
    },
    permissionButton: {
      width: '100%',
      maxWidth: 300 * scale,
      paddingVertical: 14 * scale,
      paddingHorizontal: 24 * scale,
      borderRadius: 24 * scale,
      minHeight: 48,
      justifyContent: 'center',
      alignItems: 'center',
    },
    permissionButtonText: {
      color: '#FFFFFF',
      fontWeight: '700',
    },
    manualFallbackButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8 * scale,
      width: '100%',
      maxWidth: 300 * scale,
      marginTop: 14 * scale,
      paddingVertical: 12 * scale,
      paddingHorizontal: 24 * scale,
      borderRadius: 24 * scale,
      borderWidth: 1.5,
      minHeight: 48,
    },
    manualFallbackButtonText: {
      fontWeight: '700',
    },
    modalBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.62)',
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 20 * scale,
    },
    modalCard: {
      width: '100%',
      maxWidth: 420,
      borderRadius: 24 * scale,
      borderWidth: 1,
      padding: 20 * scale,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.25,
      shadowRadius: 12,
      elevation: 10,
    },
    highContrastCard: {
      borderWidth: 2.5,
    },
    modalHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 8 * scale,
    },
    modalTitle: {
      fontWeight: '800',
      flex: 1,
    },
    modalCloseBtn: {
      minWidth: 44,
      minHeight: 44,
      justifyContent: 'center',
      alignItems: 'flex-end',
    },
    modalDesc: {
      lineHeight: 19 * scale,
      marginBottom: 14 * scale,
    },
    manualInput: {
      minHeight: 50 * scale,
      borderRadius: 14 * scale,
      borderWidth: 1,
      paddingHorizontal: 14 * scale,
      fontWeight: '700',
      letterSpacing: 0.6,
      marginBottom: 12 * scale,
    },
    sampleChipsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8 * scale,
      marginBottom: 18 * scale,
    },
    sampleChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4 * scale,
      paddingHorizontal: 10 * scale,
      paddingVertical: 7 * scale,
      borderRadius: 12 * scale,
      borderWidth: 1,
      minHeight: 36,
    },
    sampleChipText: {
      fontWeight: '700',
    },
    manualSubmitBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8 * scale,
      minHeight: 50 * scale,
      borderRadius: 16 * scale,
    },
    manualSubmitBtnDisabled: {
      opacity: 0.5,
    },
    manualSubmitBtnText: {
      color: '#FFFFFF',
      fontWeight: '700',
    },
  });
