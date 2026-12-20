import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  confirmFlyer,
  type ConfirmFlyerPayload,
  type ConfirmFlyerResponse,
  type FlyerDetail,
  scanFlyer,
} from '../api/flyerApi';
import { ApiError } from '../api/httpClient';
import {
  confirmReceipt,
  type ConfirmReceiptPayload,
  type ConfirmReceiptResponse,
  type ReceiptDetail,
  scanReceipt,
  undoReceiptListCheck,
} from '../api/receiptApi';
import { fetchStores } from '../api/storeApi';
import { FlyerReviewView } from '../components/FlyerReviewView';
import { ReceiptReviewView } from '../components/ReceiptReviewView';
import { StoreReviewsModal } from '../components/StoreReviewsModal';
import { colors, fonts, radius, shadows, spacing, typography } from '../theme/tokens';

type ScanMode = 'receipt' | 'flyer';
type FlowStep = 'capture' | 'processing' | 'review' | 'summary';

export function ScanScreen() {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const cameraRef = useRef<CameraView | null>(null);
  const [permission, requestPermission] = useCameraPermissions();

  const [scanMode, setScanMode] = useState<ScanMode>('receipt');
  const [step, setStep] = useState<FlowStep>('capture');
  const [qrCodeRaw, setQrCodeRaw] = useState<string | null>(null);
  const [scannedReceipt, setScannedReceipt] = useState<ReceiptDetail | null>(null);
  const [summary, setSummary] = useState<ConfirmReceiptResponse | null>(null);
  const [selectedStoreId, setSelectedStoreId] = useState<string | null>(null);
  const [scannedFlyer, setScannedFlyer] = useState<FlyerDetail | null>(null);
  const [flyerSummary, setFlyerSummary] = useState<ConfirmFlyerResponse | null>(null);
  const [reviewStore, setReviewStore] = useState<{ id: string; name: string } | null>(null);
  const [undone, setUndone] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const storesQuery = useQuery({
    queryKey: ['stores'],
    queryFn: () => fetchStores(),
    enabled: scanMode === 'flyer',
  });

  useEffect(() => {
    if (scanMode === 'flyer' && !selectedStoreId && storesQuery.data && storesQuery.data.length > 0) {
      setSelectedStoreId(storesQuery.data[0].id);
    }
  }, [scanMode, selectedStoreId, storesQuery.data]);

  const scanMutation = useMutation({
    mutationFn: scanReceipt,
    onSuccess: (detail) => {
      setScannedReceipt(detail);
      setErrorMessage(null);
      setStep('review');
    },
    onError: (error) => {
      setStep('capture');
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : 'Não foi possível processar a foto da notinha. Tente novamente.'
      );
    },
  });

  const confirmMutation = useMutation({
    mutationFn: ({ receiptId, payload }: { receiptId: string; payload: ConfirmReceiptPayload }) =>
      confirmReceipt(receiptId, payload),
    onSuccess: (response) => {
      setSummary(response);
      setUndone(false);
      setErrorMessage(null);
      setStep('summary');
      void queryClient.invalidateQueries({ queryKey: ['shopping-lists'] });
      void queryClient.invalidateQueries({ queryKey: ['shopping-list-detail'] });
      void queryClient.invalidateQueries({ queryKey: ['history'] });
      void queryClient.invalidateQueries({ queryKey: ['receipt-history'] });
      void queryClient.invalidateQueries({ queryKey: ['monthly-spending'] });
      void queryClient.invalidateQueries({ queryKey: ['optimize-list'] });
      void queryClient.invalidateQueries({ queryKey: ['product-offers'] });
    },
    onError: (error) => {
      setErrorMessage(error instanceof ApiError ? error.message : 'Falha ao confirmar a notinha.');
    },
  });

  const scanFlyerMutation = useMutation({
    mutationFn: scanFlyer,
    onSuccess: (detail) => {
      setScannedFlyer(detail);
      setErrorMessage(null);
      setStep('review');
    },
    onError: (error) => {
      setStep('capture');
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : 'Não foi possível ler o encarte de ofertas. Tente novamente.'
      );
    },
  });

  const confirmFlyerMutation = useMutation({
    mutationFn: ({ flyerId, payload }: { flyerId: string; payload: ConfirmFlyerPayload }) =>
      confirmFlyer(flyerId, payload),
    onSuccess: (response) => {
      setFlyerSummary(response);
      setErrorMessage(null);
      setStep('summary');
      void queryClient.invalidateQueries({ queryKey: ['optimize-list'] });
      void queryClient.invalidateQueries({ queryKey: ['product-offers'] });
    },
    onError: (error) => {
      setErrorMessage(
        error instanceof ApiError ? error.message : 'Falha ao publicar as ofertas do encarte.'
      );
    },
  });

  const undoMutation = useMutation({
    mutationFn: () => {
      if (!summary || !summary.checkedShoppingListId || summary.autoCheckedItems.length === 0) {
        return Promise.reject(new Error('Nenhum item para desfazer.'));
      }
      return undoReceiptListCheck(summary.receipt.id, {
        shoppingListId: summary.checkedShoppingListId,
        itemIds: summary.autoCheckedItems.map((item) => item.shoppingListItemId),
      });
    },
    onSuccess: () => {
      setUndone(true);
      void queryClient.invalidateQueries({ queryKey: ['shopping-lists'] });
      void queryClient.invalidateQueries({ queryKey: ['shopping-list-detail'] });
    },
    onError: (error) => {
      setErrorMessage(error instanceof ApiError ? error.message : 'Não foi possível desfazer a baixa.');
    },
  });

  function resetFlow() {
    setStep('capture');
    setQrCodeRaw(null);
    setScannedReceipt(null);
    setSummary(null);
    setScannedFlyer(null);
    setFlyerSummary(null);
    setUndone(false);
    setErrorMessage(null);
  }

  function dispatchImage(imageUri: string, mimeType: string, fileName: string) {
    if (scanMode === 'flyer') {
      if (!selectedStoreId) {
        setErrorMessage('Selecione o mercado do encarte antes de fotografar.');
        return;
      }
      setStep('processing');
      scanFlyerMutation.mutate({
        imageUri,
        mimeType,
        fileName,
        storeId: selectedStoreId,
      });
      return;
    }

    setStep('processing');
    scanMutation.mutate({
      imageUri,
      mimeType,
      fileName,
      qrCodeRaw,
    });
  }

  async function handleTakePhoto() {
    if (!cameraRef.current) {
      return;
    }
    try {
      setErrorMessage(null);
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.75 });
      if (!photo?.uri) {
        setErrorMessage('Não foi possível capturar a foto.');
        return;
      }
      dispatchImage(
        photo.uri,
        'image/jpeg',
        scanMode === 'flyer' ? 'flyer.jpg' : 'receipt.jpg'
      );
    } catch {
      setErrorMessage('Erro ao tirar a foto. Tente novamente.');
      setStep('capture');
    }
  }

  async function handlePickFromGallery() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });
    if (result.canceled || !result.assets[0]?.uri) {
      return;
    }
    const asset = result.assets[0];
    setErrorMessage(null);
    dispatchImage(
      asset.uri,
      asset.mimeType ?? 'image/jpeg',
      asset.fileName ?? (scanMode === 'flyer' ? 'flyer.jpg' : 'receipt.jpg')
    );
  }

  if (step === 'processing') {
    return (
      <View style={styles.centered}>
        <View style={styles.processingIcon}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
        <Text style={styles.title}>
          {scanMode === 'flyer' ? 'Lendo o encarte...' : 'Lendo sua notinha...'}
        </Text>
        <Text style={styles.bodyCentered}>
          {scanMode === 'flyer'
            ? 'Extraindo as ofertas promocionais para revisão rápida.'
            : 'Estamos extraindo os itens, preços e comparando com o catálogo do mercado.'}
        </Text>
      </View>
    );
  }

  if (step === 'review' && scanMode === 'flyer' && scannedFlyer) {
    return (
      <FlyerReviewView
        flyer={scannedFlyer}
        isConfirming={confirmFlyerMutation.isPending}
        errorMessage={errorMessage}
        onCancel={resetFlow}
        onConfirm={(payload) =>
          confirmFlyerMutation.mutate({ flyerId: scannedFlyer.id, payload })
        }
      />
    );
  }

  if (step === 'summary' && scanMode === 'flyer' && flyerSummary) {
    return (
      <ScrollView contentContainerStyle={styles.summaryContent} showsVerticalScrollIndicator={false}>
        <View style={styles.heroSuccessCard}>
          <View style={styles.heroDecorCircle} />
          <View style={styles.successIconBadge}>
            <Ionicons name="pricetags" size={26} color={colors.primary} />
          </View>
          <Text style={styles.heroTitle}>Encarte publicado!</Text>
          <Text style={styles.heroBody}>
            {flyerSummary.priceObservationsCreated} oferta(s) promocional(is) enviada(s) para{' '}
            {flyerSummary.flyer.storeName}.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.subtitle}>Base comunitária atualizada</Text>
          <Text style={styles.body}>
            As promoções já estão disponíveis no comparador por produto e no ranking de onde compensa comprar em São Caetano do Sul.
          </Text>
        </View>

        <Pressable accessibilityRole="button" style={styles.primaryButton} onPress={resetFlow}>
          <Ionicons name="scan-outline" size={20} color={colors.surface} />
          <Text style={styles.primaryButtonText}>Escanear novamente</Text>
        </Pressable>
      </ScrollView>
    );
  }

  if (step === 'review' && scannedReceipt) {
    return (
      <ReceiptReviewView
        receipt={scannedReceipt}
        isConfirming={confirmMutation.isPending}
        errorMessage={errorMessage}
        onCancel={resetFlow}
        onConfirm={(payload) =>
          confirmMutation.mutate({ receiptId: scannedReceipt.id, payload })
        }
      />
    );
  }

  if (step === 'summary' && summary) {
    return (
      <ScrollView contentContainerStyle={styles.summaryContent} showsVerticalScrollIndicator={false}>
        <View style={styles.heroSuccessCard}>
          <View style={styles.heroDecorCircle} />
          <View style={styles.successIconBadge}>
            <Ionicons name="checkmark" size={28} color={colors.primary} />
          </View>
          <Text style={styles.heroTitle}>Notinha salva!</Text>
          <Text style={styles.heroBody}>
            {summary.priceObservationsCreated} preço(s) registrado(s) • {summary.aliasesLearned} item(ns) memorizado(s) para este mercado.
          </Text>
        </View>

        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.subtitle}>Baixa automática na lista</Text>
            <View style={styles.countPill}>
              <Text style={styles.countPillText}>{summary.autoCheckedItems.length}</Text>
            </View>
          </View>

          {summary.autoCheckedItems.length === 0 ? (
            <Text style={styles.body}>
              Nenhum item pendente da sua lista ativa correspondeu aos produtos desta notinha.
            </Text>
          ) : (
            <>
              {summary.autoCheckedItems.map((item) => (
                <View key={item.shoppingListItemId} style={styles.checkedRow}>
                  <View style={[styles.checkBadge, undone && styles.checkBadgeUndone]}>
                    <Ionicons
                      name={undone ? 'remove' : 'checkmark'}
                      size={16}
                      color={undone ? colors.textSecondary : colors.surface}
                    />
                  </View>
                  <View style={styles.checkedTextGroup}>
                    <Text style={styles.checkedName}>{item.canonicalProductName}</Text>
                    <Text style={styles.caption}>{item.matchedVariantName}</Text>
                    {item.differentBrandWarning ? (
                      <View style={styles.warningPill}>
                        <Ionicons name="warning-outline" size={13} color={colors.secondaryDark} />
                        <Text style={styles.warningPillText}>Marca diferente da preferida</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              ))}

              {!undone ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={undoMutation.isPending}
                  style={styles.outlineButton}
                  onPress={() => undoMutation.mutate()}
                >
                  {undoMutation.isPending ? (
                    <ActivityIndicator color={colors.primary} />
                  ) : (
                    <Text style={styles.outlineButtonText}>Desfazer baixa na lista</Text>
                  )}
                </Pressable>
              ) : (
                <View style={styles.undoneBanner}>
                  <Ionicons name="refresh-outline" size={16} color={colors.textSecondary} />
                  <Text style={styles.undoneHint}>
                    Baixa desfeita! Os itens voltaram para a lista.
                  </Text>
                </View>
              )}
            </>
          )}
        </View>

        {errorMessage ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={18} color={colors.error} />
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        ) : null}

        {summary.receipt.storeId ? (
          <Pressable
            accessibilityRole="button"
            style={styles.reviewPromptCard}
            onPress={() =>
              setReviewStore({
                id: summary.receipt.storeId as string,
                name: summary.receipt.storeName ?? 'Mercado',
              })
            }
          >
            <View style={styles.reviewPromptIcon}>
              <Ionicons name="star" size={20} color={colors.secondary} />
            </View>
            <View style={styles.checkedTextGroup}>
              <Text style={styles.checkedName}>
                Como foi comprar em {summary.receipt.storeName ?? 'neste mercado'} hoje?
              </Text>
              <Text style={styles.caption}>
                Avalie limpeza, infraestrutura, qualidade e fila em segundos.
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.secondaryDark} />
          </Pressable>
        ) : null}

        <Pressable accessibilityRole="button" style={styles.primaryButton} onPress={resetFlow}>
          <Ionicons name="scan-outline" size={20} color={colors.surface} />
          <Text style={styles.primaryButtonText}>Escanear outra notinha</Text>
        </Pressable>

        <StoreReviewsModal
          visible={Boolean(reviewStore)}
          storeId={reviewStore?.id ?? null}
          storeName={reviewStore?.name}
          onClose={() => setReviewStore(null)}
        />
      </ScrollView>
    );
  }

  return (
    <View
      style={[
        styles.captureContainer,
        { paddingTop: Math.max(insets.top + spacing.xs, spacing.sm) },
      ]}
    >
      <View style={styles.modeToggleRow}>
        <Pressable
          accessibilityRole="button"
          style={[styles.modePill, scanMode === 'receipt' && styles.modePillActive]}
          onPress={() => {
            setScanMode('receipt');
            setErrorMessage(null);
          }}
        >
          <Ionicons
            name="receipt-outline"
            size={16}
            color={scanMode === 'receipt' ? colors.surface : colors.textSecondary}
          />
          <Text
            style={[
              styles.modePillText,
              scanMode === 'receipt' && styles.modePillTextActive,
            ]}
          >
            Notinha fiscal
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          style={[styles.modePill, scanMode === 'flyer' && styles.modePillActive]}
          onPress={() => {
            setScanMode('flyer');
            setErrorMessage(null);
          }}
        >
          <Ionicons
            name="pricetags-outline"
            size={16}
            color={scanMode === 'flyer' ? colors.surface : colors.textSecondary}
          />
          <Text
            style={[
              styles.modePillText,
              scanMode === 'flyer' && styles.modePillTextActive,
            ]}
          >
            Encarte de ofertas
          </Text>
        </Pressable>
      </View>

      {scanMode === 'flyer' ? (
        <View style={styles.storePickerWrapper}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.storePickerContent}
          >
            {(storesQuery.data ?? []).map((store) => {
              const active = selectedStoreId === store.id;
              return (
                <Pressable
                  key={store.id}
                  style={[styles.storeChip, active && styles.storeChipActive]}
                  onPress={() => setSelectedStoreId(store.id)}
                >
                  <Text style={[styles.storeChipText, active && styles.storeChipTextActive]}>
                    {store.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {errorMessage ? (
        <View style={styles.errorBanner}>
          <Ionicons name="alert-circle-outline" size={18} color={colors.error} />
          <Text style={styles.errorText}>{errorMessage}</Text>
        </View>
      ) : null}

      {!permission?.granted ? (
        <ScrollView contentContainerStyle={styles.permissionScroll}>
          <View style={styles.permissionCard}>
            <View style={styles.permissionIcon}>
              <Ionicons name="camera-outline" size={38} color={colors.primary} />
            </View>
            <Text style={styles.title}>Precisamos da sua câmera</Text>
            <Text style={styles.bodyCentered}>
              Use a câmera para ler o QR Code e fotografar a notinha fiscal com nitidez, ou escolha uma foto já salva na galeria.
            </Text>
            <Pressable
              accessibilityRole="button"
              style={[styles.primaryButton, styles.fullWidth]}
              onPress={requestPermission}
            >
              <Ionicons name="camera-outline" size={20} color={colors.surface} />
              <Text style={styles.primaryButtonText}>Permitir câmera</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              style={[styles.outlineButton, styles.fullWidth]}
              onPress={() => void handlePickFromGallery()}
            >
              <Ionicons name="images-outline" size={20} color={colors.primary} />
              <Text style={styles.outlineButtonText}>Escolher foto da galeria</Text>
            </Pressable>
          </View>
        </ScrollView>
      ) : (
        <>
          <View style={styles.cameraWrapper}>
            <CameraView
              ref={cameraRef}
              style={styles.camera}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={
                scanMode === 'flyer' || qrCodeRaw
                  ? undefined
                  : (event) => {
                      if (event.data) {
                        setQrCodeRaw(event.data);
                      }
                    }
              }
            />
            <View style={styles.overlay}>
              <Ionicons
                name={
                  scanMode === 'flyer'
                    ? 'pricetags-outline'
                    : qrCodeRaw
                      ? 'checkmark-circle'
                      : 'qr-code-outline'
                }
                size={18}
                color={qrCodeRaw && scanMode === 'receipt' ? colors.accent : colors.surface}
              />
              <Text style={styles.overlayHint}>
                {scanMode === 'flyer'
                  ? 'Fotografe o encarte de ofertas com preços bem visíveis.'
                  : qrCodeRaw
                    ? 'QR Code lido! Agora tire uma foto nítida do cupom inteiro.'
                    : 'Aponte para o QR Code (opcional) e fotografe o cupom com boa luz.'}
              </Text>
            </View>
          </View>

          <View style={styles.controls}>
            {scanMode === 'receipt' && qrCodeRaw ? (
              <View style={styles.qrBadge}>
                <Ionicons name="checkmark-circle" size={18} color={colors.primary} />
                <Text style={styles.qrBadgeText}>QR Code capturado com sucesso</Text>
                <Pressable onPress={() => setQrCodeRaw(null)} hitSlop={8}>
                  <Text style={styles.clearQr}>Limpar</Text>
                </Pressable>
              </View>
            ) : null}

            <Pressable
              accessibilityRole="button"
              style={styles.primaryButton}
              onPress={() => void handleTakePhoto()}
            >
              <Ionicons name="camera" size={20} color={colors.surface} />
              <Text style={styles.primaryButtonText}>
                {scanMode === 'flyer' ? 'Tirar foto do encarte' : 'Tirar foto da notinha'}
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              style={styles.outlineButton}
              onPress={() => void handlePickFromGallery()}
            >
              <Ionicons name="images-outline" size={20} color={colors.primary} />
              <Text style={styles.outlineButtonText}>Escolher foto da galeria</Text>
            </Pressable>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  captureContainer: {
    flex: 1,
    backgroundColor: colors.background,
  },
  modeToggleRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xs,
  },
  modePill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 42,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderColor: colors.borderStrong,
    borderWidth: 1,
  },
  modePillActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  modePillText: {
    color: colors.textSecondary,
    fontFamily: fonts.bold,
    fontSize: typography.caption + 1,
  },
  modePillTextActive: {
    color: colors.surface,
  },
  storePickerWrapper: {
    paddingBottom: spacing.xs,
  },
  storePickerContent: {
    paddingHorizontal: spacing.md,
    gap: spacing.xs + 2,
  },
  storeChip: {
    minHeight: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderColor: colors.borderStrong,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storeChipActive: {
    backgroundColor: colors.secondarySoft,
    borderColor: colors.secondary,
  },
  storeChipText: {
    color: colors.textSecondary,
    fontFamily: fonts.bold,
    fontSize: typography.micro,
  },
  storeChipTextActive: {
    color: colors.secondaryDark,
  },
  reviewPromptCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    backgroundColor: colors.secondarySoft,
    borderColor: colors.secondaryBorder,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  reviewPromptIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraWrapper: {
    flex: 1,
    position: 'relative',
    backgroundColor: '#111827',
    marginHorizontal: spacing.md,
    marginTop: spacing.xs,
    borderRadius: radius.xl,
    overflow: 'hidden',
  },
  camera: {
    flex: 1,
  },
  overlay: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    top: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: 'rgba(28, 25, 23, 0.78)',
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  overlayHint: {
    flex: 1,
    color: colors.surface,
    fontFamily: fonts.semiBold,
    fontSize: typography.caption,
    lineHeight: 19,
  },
  controls: {
    backgroundColor: colors.background,
    padding: spacing.md,
    gap: spacing.sm,
  },
  qrBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    backgroundColor: colors.primarySoft,
    borderColor: colors.primaryMuted,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: 10,
  },
  qrBadgeText: {
    flex: 1,
    color: colors.primary,
    fontFamily: fonts.bold,
    fontSize: typography.caption,
  },
  clearQr: {
    color: colors.textSecondary,
    fontFamily: fonts.bold,
    fontSize: typography.caption,
  },
  permissionScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: spacing.md,
  },
  permissionCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.xl,
    padding: spacing.lg,
    alignItems: 'center',
    gap: spacing.md,
    ...shadows.elevated,
  },
  permissionIcon: {
    width: 76,
    height: 76,
    borderRadius: radius.xl,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullWidth: {
    width: '100%',
  },
  centered: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    gap: spacing.md,
  },
  processingIcon: {
    width: 80,
    height: 80,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryContent: {
    padding: spacing.md,
    gap: spacing.md,
    backgroundColor: colors.background,
    flexGrow: 1,
    paddingBottom: spacing.xl,
  },
  heroSuccessCard: {
    backgroundColor: colors.primary,
    borderRadius: radius.xl,
    padding: spacing.lg,
    alignItems: 'center',
    gap: spacing.sm,
    overflow: 'hidden',
    position: 'relative',
    ...shadows.elevated,
  },
  heroDecorCircle: {
    position: 'absolute',
    top: -40,
    right: -40,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  successIconBadge: {
    width: 56,
    height: 56,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: {
    color: colors.surface,
    fontFamily: fonts.extraBold,
    fontSize: typography.title + 2,
  },
  heroBody: {
    color: 'rgba(255, 255, 255, 0.9)',
    fontFamily: fonts.medium,
    fontSize: typography.body,
    lineHeight: 22,
    textAlign: 'center',
  },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md + 2,
    gap: spacing.sm + 4,
    ...shadows.card,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  countPill: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
  },
  countPillText: {
    color: colors.primary,
    fontFamily: fonts.bold,
    fontSize: typography.caption,
  },
  title: {
    color: colors.text,
    fontFamily: fonts.extraBold,
    fontSize: typography.title,
    textAlign: 'center',
  },
  subtitle: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.subtitle,
  },
  body: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.body,
    lineHeight: 22,
  },
  bodyCentered: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.body,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 300,
  },
  caption: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
  },
  checkedRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm + 2,
    paddingVertical: 4,
  },
  checkBadge: {
    width: 26,
    height: 26,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  checkBadgeUndone: {
    backgroundColor: colors.surfaceMuted,
  },
  checkedTextGroup: {
    flex: 1,
    gap: 3,
  },
  checkedName: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  warningPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    backgroundColor: colors.secondarySoft,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    marginTop: 2,
  },
  warningPillText: {
    color: colors.secondaryDark,
    fontFamily: fonts.bold,
    fontSize: typography.micro,
  },
  undoneBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.sm,
    padding: spacing.sm + 2,
  },
  undoneHint: {
    color: colors.textSecondary,
    fontFamily: fonts.semiBold,
    fontSize: typography.caption,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.errorBackground,
    borderColor: colors.errorBorder,
    borderWidth: 1,
    marginHorizontal: spacing.md,
    marginTop: spacing.xs,
    borderRadius: radius.sm,
    padding: spacing.sm + 4,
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
  primaryButton: {
    flexDirection: 'row',
    gap: spacing.xs + 2,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  primaryButtonText: {
    color: colors.surface,
    fontFamily: fonts.bold,
    fontSize: typography.bodyLarge,
  },
  outlineButton: {
    flexDirection: 'row',
    gap: spacing.xs + 2,
    backgroundColor: colors.surface,
    borderColor: colors.borderStrong,
    borderWidth: 1.5,
    borderRadius: radius.md,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  outlineButtonText: {
    color: colors.primary,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
});
