import { Ionicons } from '@expo/vector-icons';
import { CameraView, type BarcodeScanningResult, useCameraPermissions } from 'expo-camera';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { type EanLookupResponse, lookupVariantByEan } from '../api/catalogApi';
import { ApiError } from '../api/httpClient';
import type { AddShoppingListItemPayload } from '../api/shoppingListApi';
import { colors, fonts, radius, shadows, spacing, typography } from '../theme/tokens';

interface BarcodeScannerModalProps {
  visible: boolean;
  isSubmitting: boolean;
  onClose: () => void;
  onAddItem: (payload: AddShoppingListItemPayload) => void;
  onNotFound: (lookup: EanLookupResponse) => void;
}

export function BarcodeScannerModal({
  visible,
  isSubmitting,
  onClose,
  onAddItem,
  onNotFound,
}: BarcodeScannerModalProps) {
  const [permission, requestPermission] = useCameraPermissions();
  const scanLockRef = useRef(false);

  const [manualEan, setManualEan] = useState('');
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupResult, setLookupResult] = useState<EanLookupResponse | null>(null);
  const [quantityInput, setQuantityInput] = useState('1');

  useEffect(() => {
    if (!visible) {
      scanLockRef.current = false;
      setManualEan('');
      setIsLookingUp(false);
      setLookupError(null);
      setLookupResult(null);
      setQuantityInput('1');
    }
  }, [visible]);

  async function performLookup(rawCode: string) {
    const digits = rawCode.replace(/\D/g, '');
    if (digits.length < 8 || digits.length > 14) {
      setLookupError('Digite um código de barras válido (8 a 14 números).');
      return;
    }

    scanLockRef.current = true;
    setIsLookingUp(true);
    setLookupError(null);
    setLookupResult(null);
    setManualEan(digits);

    try {
      const response = await lookupVariantByEan(digits);
      setLookupResult(response);
      if (response.foundLocally && response.variant) {
        setQuantityInput(String(response.variant.packageQuantity).replace('.', ','));
      }
    } catch (error) {
      setLookupError(
        error instanceof ApiError
          ? error.message
          : 'Não foi possível consultar este código de barras.'
      );
      scanLockRef.current = false;
    } finally {
      setIsLookingUp(false);
    }
  }

  function handleBarcodeScanned(result: BarcodeScanningResult) {
    if (scanLockRef.current || isLookingUp || lookupResult) {
      return;
    }
    const code = result.data?.trim();
    if (code) {
      void performLookup(code);
    }
  }

  function resetScan() {
    scanLockRef.current = false;
    setLookupResult(null);
    setLookupError(null);
    setManualEan('');
    setQuantityInput('1');
  }

  function handleAdd(mode: 'SPECIFIC_VARIANT' | 'CHEAPEST') {
    const variant = lookupResult?.variant;
    if (!variant) {
      return;
    }
    const parsedQty = Number(quantityInput.trim().replace(',', '.'));
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setLookupError('Informe uma quantidade válida maior que zero.');
      return;
    }
    setLookupError(null);
    onAddItem({
      canonicalProductId: variant.canonicalProductId,
      desiredQuantity: parsedQty,
      desiredUnit: variant.packageUnit,
      preferenceMode: mode,
      preferredVariantId: mode === 'SPECIFIC_VARIANT' ? variant.id : undefined,
    });
  }

  const foundVariant = lookupResult?.foundLocally ? lookupResult.variant : null;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text style={styles.headerTitle}>Bipar embalagem</Text>
              <Text style={styles.headerSub}>
                Aponte para o código de barras do produto na despensa
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Fechar scanner"
              style={styles.closeButton}
              onPress={onClose}
            >
              <Ionicons name="close" size={22} color={colors.text} />
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {!lookupResult ? (
              <>
                <View style={styles.cameraContainer}>
                  {permission?.granted ? (
                    <>
                      <CameraView
                        style={styles.camera}
                        facing="back"
                        barcodeScannerSettings={{
                          barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'],
                        }}
                        onBarcodeScanned={isLookingUp ? undefined : handleBarcodeScanned}
                      />
                      <View pointerEvents="none" style={styles.scanFrameOverlay}>
                        <View style={styles.scanFrame} />
                      </View>
                    </>
                  ) : (
                    <View style={styles.permissionBox}>
                      <Ionicons name="barcode-outline" size={38} color={colors.primary} />
                      <Text style={styles.permissionTitle}>Permita acesso à câmera</Text>
                      <Text style={styles.permissionBody}>
                        Ou digite o código de barras manualmente logo abaixo.
                      </Text>
                      <Pressable
                        accessibilityRole="button"
                        style={styles.permissionButton}
                        onPress={() => {
                          void requestPermission();
                        }}
                      >
                        <Text style={styles.permissionButtonText}>Permitir câmera</Text>
                      </Pressable>
                    </View>
                  )}
                </View>

                <View style={styles.manualCard}>
                  <Text style={styles.label}>Ou digite o código de barras (EAN)</Text>
                  <View style={styles.manualRow}>
                    <TextInput
                      style={styles.input}
                      value={manualEan}
                      onChangeText={setManualEan}
                      keyboardType="number-pad"
                      placeholder="Ex.: 7896005800010"
                      placeholderTextColor={colors.textMuted}
                      editable={!isLookingUp}
                    />
                    <Pressable
                      accessibilityRole="button"
                      disabled={isLookingUp}
                      style={({ pressed }) => [styles.searchButton, pressed && styles.pressed]}
                      onPress={() => {
                        void performLookup(manualEan);
                      }}
                    >
                      {isLookingUp ? (
                        <ActivityIndicator size="small" color={colors.surface} />
                      ) : (
                        <Text style={styles.searchButtonText}>Buscar</Text>
                      )}
                    </Pressable>
                  </View>
                </View>

                {isLookingUp ? (
                  <View style={styles.loadingRow}>
                    <ActivityIndicator size="small" color={colors.primary} />
                    <Text style={styles.mutedText}>Buscando produto...</Text>
                  </View>
                ) : null}

                {lookupError ? (
                  <View style={styles.errorBox}>
                    <Ionicons name="alert-circle-outline" size={18} color={colors.error} />
                    <Text style={styles.errorText}>{lookupError}</Text>
                  </View>
                ) : null}
              </>
            ) : foundVariant ? (
              <View style={styles.resultCard}>
                <View style={styles.foundBadge}>
                  <Ionicons name="checkmark-circle" size={16} color={colors.primary} />
                  <Text style={styles.foundBadgeText}>Produto encontrado • EAN {lookupResult.ean}</Text>
                </View>

                <Text style={styles.productTitle}>{foundVariant.variantName}</Text>
                <Text style={styles.productMeta}>
                  {lookupResult.canonicalProductName} • {foundVariant.brand} •{' '}
                  {foundVariant.packageQuantity} {foundVariant.packageUnit}
                </Text>

                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Quantidade desejada ({foundVariant.packageUnit})</Text>
                  <TextInput
                    style={styles.qtyInput}
                    value={quantityInput}
                    onChangeText={setQuantityInput}
                    keyboardType="decimal-pad"
                    editable={!isSubmitting}
                  />
                </View>

                {lookupError ? (
                  <View style={styles.errorBox}>
                    <Ionicons name="alert-circle-outline" size={18} color={colors.error} />
                    <Text style={styles.errorText}>{lookupError}</Text>
                  </View>
                ) : null}

                <Pressable
                  accessibilityRole="button"
                  disabled={isSubmitting}
                  style={({ pressed }) => [
                    styles.primaryButton,
                    (pressed || isSubmitting) && styles.pressed,
                  ]}
                  onPress={() => handleAdd('SPECIFIC_VARIANT')}
                >
                  {isSubmitting ? (
                    <ActivityIndicator color={colors.surface} />
                  ) : (
                    <>
                      <Ionicons name="bookmark-outline" size={18} color={colors.surface} />
                      <Text style={styles.primaryButtonText}>Adicionar exatamente este</Text>
                    </>
                  )}
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  disabled={isSubmitting}
                  style={({ pressed }) => [
                    styles.secondaryButton,
                    (pressed || isSubmitting) && styles.pressed,
                  ]}
                  onPress={() => handleAdd('CHEAPEST')}
                >
                  <Ionicons name="pricetag-outline" size={18} color={colors.primary} />
                  <Text style={styles.secondaryButtonText}>Qualquer marca mais barata</Text>
                </Pressable>

                <Pressable accessibilityRole="button" style={styles.linkButton} onPress={resetScan}>
                  <Text style={styles.linkButtonText}>Bipar outro código</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.resultCard}>
                <View style={styles.notFoundBadge}>
                  <Ionicons name="help-circle-outline" size={16} color={colors.secondaryDark} />
                  <Text style={styles.notFoundBadgeText}>
                    EAN {lookupResult.ean} não cadastrado
                  </Text>
                </View>

                <Text style={styles.productTitle}>Produto ainda não está no catálogo</Text>
                {lookupResult.externalSuggestion ? (
                  <View style={styles.suggestionBox}>
                    <Text style={styles.suggestionTitle}>Sugestão encontrada (Open Food Facts)</Text>
                    <Text style={styles.suggestionBody}>
                      {[
                        lookupResult.externalSuggestion.productName,
                        lookupResult.externalSuggestion.brand,
                        lookupResult.externalSuggestion.packageQuantity &&
                        lookupResult.externalSuggestion.packageUnit
                          ? `${lookupResult.externalSuggestion.packageQuantity} ${lookupResult.externalSuggestion.packageUnit}`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' • ')}
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.mutedText}>
                    Você pode cadastrar rapidamente este produto e já adicioná-lo à lista.
                  </Text>
                )}

                <Pressable
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
                  onPress={() => onNotFound(lookupResult)}
                >
                  <Ionicons name="add-circle-outline" size={19} color={colors.surface} />
                  <Text style={styles.primaryButtonText}>Cadastrar e adicionar</Text>
                </Pressable>

                <Pressable accessibilityRole="button" style={styles.linkButton} onPress={resetScan}>
                  <Text style={styles.linkButtonText}>Bipar outro código</Text>
                </Pressable>
              </View>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 25, 23, 0.5)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    maxHeight: '90%',
    minHeight: '55%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  headerTitle: {
    color: colors.text,
    fontFamily: fonts.extraBold,
    fontSize: typography.subtitle + 1,
  },
  headerSub: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
  },
  closeButton: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    padding: spacing.md,
    gap: spacing.md,
    paddingBottom: spacing.xl,
  },
  cameraContainer: {
    height: 240,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
  },
  camera: {
    flex: 1,
  },
  scanFrameOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanFrame: {
    width: '72%',
    height: 110,
    borderRadius: radius.md,
    borderWidth: 3,
    borderColor: colors.accent,
    backgroundColor: 'rgba(22, 121, 75, 0.08)',
  },
  permissionBox: {
    flex: 1,
    padding: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs + 2,
  },
  permissionTitle: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.bodyLarge,
  },
  permissionBody: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
    textAlign: 'center',
  },
  permissionButton: {
    marginTop: spacing.xs,
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permissionButtonText: {
    color: colors.surface,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  manualCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.xs + 4,
    ...shadows.card,
  },
  manualRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  label: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  input: {
    flex: 1,
    backgroundColor: colors.background,
    borderColor: colors.borderStrong,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    minHeight: 48,
    fontFamily: fonts.medium,
    fontSize: typography.body,
    color: colors.text,
  },
  qtyInput: {
    backgroundColor: colors.background,
    borderColor: colors.borderStrong,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    minHeight: 48,
    fontFamily: fonts.bold,
    fontSize: typography.bodyLarge,
    color: colors.text,
  },
  searchButton: {
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md + 4,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchButtonText: {
    color: colors.surface,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  mutedText: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.body,
    lineHeight: 21,
  },
  resultCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md + 2,
    gap: spacing.sm + 2,
    ...shadows.card,
  },
  foundBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: colors.primarySoft,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: 5,
  },
  foundBadgeText: {
    color: colors.primaryDark,
    fontFamily: fonts.bold,
    fontSize: typography.micro,
  },
  notFoundBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: colors.secondarySoft,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: 5,
  },
  notFoundBadgeText: {
    color: colors.secondaryDark,
    fontFamily: fonts.bold,
    fontSize: typography.micro,
  },
  productTitle: {
    color: colors.text,
    fontFamily: fonts.extraBold,
    fontSize: typography.title - 2,
  },
  productMeta: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.body,
  },
  fieldGroup: {
    gap: 6,
    marginTop: spacing.xs,
  },
  suggestionBox: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primaryMuted,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.sm + 4,
    gap: 3,
  },
  suggestionTitle: {
    color: colors.primaryDark,
    fontFamily: fonts.bold,
    fontSize: typography.caption,
  },
  suggestionBody: {
    color: colors.text,
    fontFamily: fonts.semiBold,
    fontSize: typography.body,
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    minHeight: 52,
    marginTop: spacing.xs,
  },
  primaryButtonText: {
    color: colors.surface,
    fontFamily: fonts.bold,
    fontSize: typography.bodyLarge,
  },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primarySoft,
    borderColor: colors.primaryMuted,
    borderWidth: 1.5,
    borderRadius: radius.md,
    minHeight: 50,
  },
  secondaryButtonText: {
    color: colors.primaryDark,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  linkButton: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkButtonText: {
    color: colors.textSecondary,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.errorBackground,
    borderColor: colors.errorBorder,
    borderWidth: 1,
    borderRadius: radius.sm,
    padding: spacing.sm + 4,
  },
  errorText: {
    flex: 1,
    color: colors.error,
    fontFamily: fonts.semiBold,
    fontSize: typography.caption + 1,
  },
  pressed: {
    opacity: 0.85,
  },
});
