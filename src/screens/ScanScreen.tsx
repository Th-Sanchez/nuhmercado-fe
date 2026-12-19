import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ApiError } from '../api/httpClient';
import {
  confirmReceipt,
  type ConfirmReceiptPayload,
  type ConfirmReceiptResponse,
  type ReceiptDetail,
  scanReceipt,
  undoReceiptListCheck,
} from '../api/receiptApi';
import { ReceiptReviewView } from '../components/ReceiptReviewView';
import { colors, radius, spacing, typography } from '../theme/tokens';

type FlowStep = 'capture' | 'processing' | 'review' | 'summary';

export function ScanScreen() {
  const queryClient = useQueryClient();
  const cameraRef = useRef<CameraView | null>(null);
  const [permission, requestPermission] = useCameraPermissions();

  const [step, setStep] = useState<FlowStep>('capture');
  const [qrCodeRaw, setQrCodeRaw] = useState<string | null>(null);
  const [scannedReceipt, setScannedReceipt] = useState<ReceiptDetail | null>(null);
  const [summary, setSummary] = useState<ConfirmReceiptResponse | null>(null);
  const [undone, setUndone] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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
      void queryClient.invalidateQueries({ queryKey: ['receipt-history'] });
      void queryClient.invalidateQueries({ queryKey: ['monthly-spending'] });
    },
    onError: (error) => {
      setErrorMessage(error instanceof ApiError ? error.message : 'Falha ao confirmar a notinha.');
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
    setUndone(false);
    setErrorMessage(null);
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
      setStep('processing');
      scanMutation.mutate({
        imageUri: photo.uri,
        mimeType: 'image/jpeg',
        fileName: 'receipt.jpg',
        qrCodeRaw,
      });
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
    setStep('processing');
    scanMutation.mutate({
      imageUri: asset.uri,
      mimeType: asset.mimeType ?? 'image/jpeg',
      fileName: asset.fileName ?? 'receipt.jpg',
      qrCodeRaw,
    });
  }

  if (step === 'processing') {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.title}>Lendo sua notinha...</Text>
        <Text style={styles.body}>
          Estamos extraindo os itens, preços e comparando com seu catálogo.
        </Text>
      </View>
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
      <ScrollView contentContainerStyle={styles.summaryContent}>
        <View style={styles.card}>
          <View style={styles.successHeader}>
            <Ionicons name="checkmark-circle" size={34} color={colors.primary} />
            <Text style={styles.title}>Notinha salva!</Text>
          </View>
          <Text style={styles.body}>
            {summary.priceObservationsCreated} preço(s) registrado(s) • {summary.aliasesLearned} item(ns) memorizado(s) para este mercado.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.subtitle}>
            Baixa automática na lista ({summary.autoCheckedItems.length})
          </Text>

          {summary.autoCheckedItems.length === 0 ? (
            <Text style={styles.body}>
              Nenhum item pendente da sua lista ativa correspondeu aos produtos desta notinha.
            </Text>
          ) : (
            <>
              {summary.autoCheckedItems.map((item) => (
                <View key={item.shoppingListItemId} style={styles.checkedRow}>
                  <Ionicons
                    name={undone ? 'square-outline' : 'checkbox'}
                    size={22}
                    color={undone ? colors.textSecondary : colors.primary}
                  />
                  <View style={styles.checkedTextGroup}>
                    <Text style={styles.checkedName}>{item.canonicalProductName}</Text>
                    <Text style={styles.caption}>
                      {item.matchedVariantName}
                      {item.differentBrandWarning ? ' (marca diferente da preferida)' : ''}
                    </Text>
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
                <Text style={styles.undoneHint}>Baixa desfeita! Os itens voltaram para "A comprar".</Text>
              )}
            </>
          )}
        </View>

        {errorMessage ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        ) : null}

        <Pressable accessibilityRole="button" style={styles.primaryButton} onPress={resetFlow}>
          <Text style={styles.primaryButtonText}>Escanear outra notinha</Text>
        </Pressable>
      </ScrollView>
    );
  }

  return (
    <View style={styles.captureContainer}>
      {errorMessage ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{errorMessage}</Text>
        </View>
      ) : null}

      {!permission?.granted ? (
        <View style={styles.permissionCard}>
          <Ionicons name="camera-outline" size={40} color={colors.primary} />
          <Text style={styles.title}>Precisamos da sua câmera</Text>
          <Text style={styles.body}>
            Use a câmera para ler o QR Code e fotografar a notinha fiscal, ou escolha uma foto já salva.
          </Text>
          <Pressable accessibilityRole="button" style={styles.primaryButton} onPress={requestPermission}>
            <Text style={styles.primaryButtonText}>Permitir câmera</Text>
          </Pressable>
          <Pressable accessibilityRole="button" style={styles.outlineButton} onPress={() => void handlePickFromGallery()}>
            <Text style={styles.outlineButtonText}>Escolher foto da galeria</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <View style={styles.cameraWrapper}>
            <CameraView
              ref={cameraRef}
              style={styles.camera}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={
                qrCodeRaw
                  ? undefined
                  : (event) => {
                      if (event.data) {
                        setQrCodeRaw(event.data);
                      }
                    }
              }
            />
            <View style={styles.overlay}>
              <Text style={styles.overlayHint}>
                {qrCodeRaw
                  ? 'QR Code detectado! Agora tire uma foto bem nítida do cupom inteiro.'
                  : '1. Aponte para o QR Code (opcional)  •  2. Fotografe o cupom com boa luz.'}
              </Text>
            </View>
          </View>

          <View style={styles.controls}>
            {qrCodeRaw ? (
              <View style={styles.qrBadge}>
                <Ionicons name="qr-code-outline" size={18} color={colors.primary} />
                <Text style={styles.qrBadgeText}>QR Code capturado com sucesso</Text>
                <Pressable onPress={() => setQrCodeRaw(null)}>
                  <Text style={styles.clearQr}>Limpar</Text>
                </Pressable>
              </View>
            ) : null}

            <Pressable accessibilityRole="button" style={styles.primaryButton} onPress={() => void handleTakePhoto()}>
              <Text style={styles.primaryButtonText}>Tirar foto da notinha</Text>
            </Pressable>

            <Pressable accessibilityRole="button" style={styles.outlineButton} onPress={() => void handlePickFromGallery()}>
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
  cameraWrapper: {
    flex: 1,
    position: 'relative',
    backgroundColor: '#000000',
  },
  camera: {
    flex: 1,
  },
  overlay: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    top: spacing.md,
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    borderRadius: radius.sm,
    padding: spacing.sm,
  },
  overlayHint: {
    color: colors.surface,
    fontSize: typography.caption,
    textAlign: 'center',
    fontWeight: '600',
  },
  controls: {
    backgroundColor: colors.surface,
    borderTopColor: colors.border,
    borderTopWidth: 1,
    padding: spacing.md,
    gap: spacing.sm,
  },
  qrBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.successBackground,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 8,
  },
  qrBadgeText: {
    flex: 1,
    color: colors.primary,
    fontSize: typography.caption,
    fontWeight: '700',
  },
  clearQr: {
    color: colors.textSecondary,
    fontSize: typography.caption,
    fontWeight: '700',
  },
  permissionCard: {
    margin: spacing.md,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.lg,
    gap: spacing.md,
  },
  centered: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    gap: spacing.md,
  },
  summaryContent: {
    padding: spacing.md,
    gap: spacing.md,
    backgroundColor: colors.background,
    flexGrow: 1,
  },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  successHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    color: colors.text,
    fontSize: typography.title,
    fontWeight: '700',
  },
  subtitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  body: {
    color: colors.textSecondary,
    fontSize: typography.body,
    lineHeight: 24,
  },
  caption: {
    color: colors.textSecondary,
    fontSize: typography.caption,
  },
  checkedRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    paddingVertical: 4,
  },
  checkedTextGroup: {
    flex: 1,
    gap: 2,
  },
  checkedName: {
    color: colors.text,
    fontSize: typography.body,
    fontWeight: '600',
  },
  undoneHint: {
    color: colors.textSecondary,
    fontSize: typography.caption,
    fontStyle: 'italic',
  },
  errorBanner: {
    backgroundColor: colors.errorBackground,
    padding: spacing.md,
  },
  errorBox: {
    backgroundColor: colors.errorBackground,
    borderRadius: radius.sm,
    padding: spacing.md,
  },
  errorText: {
    color: colors.error,
    fontSize: typography.body,
  },
  primaryButton: {
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  primaryButtonText: {
    color: colors.surface,
    fontSize: typography.body,
    fontWeight: '700',
  },
  outlineButton: {
    borderColor: colors.primary,
    borderWidth: 1,
    borderRadius: radius.sm,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  outlineButtonText: {
    color: colors.primary,
    fontSize: typography.body,
    fontWeight: '700',
  },
});
