import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fetchApiHealth } from '../api/healthApi';
import { ApiError } from '../api/httpClient';
import { updateMyProfile } from '../api/userApi';
import { useAuth } from '../auth/AuthContext';
import { BrandMark } from '../components/BrandMark';
import { env } from '../config/env';
import {
  findMatchingNeighborhood,
  roundCoordinate,
  SCS_NEIGHBORHOODS,
} from '../constants/scsNeighborhoods';
import { colors, fonts, radius, shadows, spacing, typography } from '../theme/tokens';

const RADIUS_PRESETS = [3, 5, 10] as const;

function formatDecimal(value: number | undefined): string {
  if (value === undefined || Number.isNaN(value)) {
    return '';
  }
  return value.toFixed(2).replace('.', ',');
}

function parseDecimalInput(raw: string): number | null {
  const normalized = raw.trim().replace(',', '.');
  if (!normalized) {
    return null;
  }
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) {
    return null;
  }
  return Math.round(parsed * 100) / 100;
}

function getInitials(name: string | undefined): string {
  if (!name) {
    return 'NM';
  }
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const { user, setUser, signOut } = useAuth();
  const queryClient = useQueryClient();

  const [name, setName] = useState(user?.name ?? '');
  const [costPerKm, setCostPerKm] = useState(formatDecimal(user?.costPerKm));
  const [timePenaltyPerMin, setTimePenaltyPerMin] = useState(formatDecimal(user?.timePenaltyPerMin));
  const [maxRadiusKm, setMaxRadiusKm] = useState(formatDecimal(user?.maxRadiusKm));
  const [minSplitSavings, setMinSplitSavings] = useState(formatDecimal(user?.minSplitSavings));
  const [defaultLatitude, setDefaultLatitude] = useState<number | null>(
    user?.defaultLatitude ?? null
  );
  const [defaultLongitude, setDefaultLongitude] = useState<number | null>(
    user?.defaultLongitude ?? null
  );
  const [isLocating, setIsLocating] = useState(false);
  const [locationFeedback, setLocationFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [formFeedback, setFormFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!user) {
      return;
    }
    setName(user.name);
    setCostPerKm(formatDecimal(user.costPerKm));
    setTimePenaltyPerMin(formatDecimal(user.timePenaltyPerMin));
    setMaxRadiusKm(formatDecimal(user.maxRadiusKm));
    setMinSplitSavings(formatDecimal(user.minSplitSavings));
    setDefaultLatitude(user.defaultLatitude ?? null);
    setDefaultLongitude(user.defaultLongitude ?? null);
  }, [user]);

  const updateMutation = useMutation({
    mutationFn: updateMyProfile,
    onSuccess: (updatedUser) => {
      setUser(updatedUser);
      queryClient.setQueryData(['my-profile'], updatedUser);
      void queryClient.invalidateQueries({ queryKey: ['optimize-list'] });
      setFormFeedback({ type: 'success', text: 'Preferências salvas com sucesso!' });
    },
    onError: (error) => {
      if (error instanceof ApiError) {
        const detail = error.fieldErrors[0]?.message;
        setFormFeedback({ type: 'error', text: detail ?? error.message });
      } else {
        setFormFeedback({ type: 'error', text: 'Não foi possível salvar suas alterações.' });
      }
    },
  });

  const healthQuery = useQuery({
    queryKey: ['api-health'],
    queryFn: fetchApiHealth,
  });

  const isHealthy = healthQuery.data?.status === 'UP';
  const currentRadiusNum = parseDecimalInput(maxRadiusKm);
  const activeNeighborhood = findMatchingNeighborhood(defaultLatitude, defaultLongitude);
  const hasSavedCoordinates = defaultLatitude !== null && defaultLongitude !== null;

  async function handleUseGpsLocation() {
    setLocationFeedback(null);
    setIsLocating(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        setLocationFeedback({
          type: 'error',
          text: 'Permissão de localização negada. Escolha um bairro de São Caetano do Sul acima.',
        });
        return;
      }
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setDefaultLatitude(roundCoordinate(position.coords.latitude));
      setDefaultLongitude(roundCoordinate(position.coords.longitude));
      setLocationFeedback({
        type: 'success',
        text: 'Localização atual capturada! Toque em "Salvar preferências" para confirmar.',
      });
    } catch {
      setLocationFeedback({
        type: 'error',
        text: 'Não foi possível obter sua localização agora. Você pode escolher um bairro acima.',
      });
    } finally {
      setIsLocating(false);
    }
  }

  function handleSave() {
    const trimmedName = name.trim();
    const parsedCostPerKm = parseDecimalInput(costPerKm);
    const parsedTimePenalty = parseDecimalInput(timePenaltyPerMin);
    const parsedMaxRadius = parseDecimalInput(maxRadiusKm);
    const parsedMinSplit = parseDecimalInput(minSplitSavings);

    if (trimmedName.length < 2) {
      setFormFeedback({ type: 'error', text: 'Nome deve ter pelo menos 2 caracteres.' });
      return;
    }
    if (parsedCostPerKm === null || parsedCostPerKm < 0) {
      setFormFeedback({ type: 'error', text: 'Informe um custo por km válido (>= 0).' });
      return;
    }
    if (parsedTimePenalty === null || parsedTimePenalty < 0) {
      setFormFeedback({ type: 'error', text: 'Informe uma penalidade por minuto válida (>= 0).' });
      return;
    }
    if (parsedMaxRadius === null || parsedMaxRadius < 0.01) {
      setFormFeedback({ type: 'error', text: 'Informe um raio máximo maior que zero.' });
      return;
    }
    if (parsedMinSplit === null || parsedMinSplit < 0) {
      setFormFeedback({ type: 'error', text: 'Informe uma economia mínima válida (>= 0).' });
      return;
    }

    setFormFeedback(null);
    updateMutation.mutate({
      name: trimmedName,
      costPerKm: parsedCostPerKm,
      timePenaltyPerMin: parsedTimePenalty,
      maxRadiusKm: parsedMaxRadius,
      minSplitSavings: parsedMinSplit,
      ...(defaultLatitude !== null && defaultLongitude !== null
        ? { defaultLatitude, defaultLongitude }
        : {}),
    });
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.container,
          { paddingTop: Math.max(insets.top + spacing.sm, spacing.md) },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topHeader}>
          <BrandMark variant="inline" locationLabel="SCS • SP" />
          <Text style={styles.pageTitle}>Perfil</Text>
        </View>

        <View style={styles.heroCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{getInitials(user?.name)}</Text>
          </View>
          <View style={styles.heroTextGroup}>
            <Text style={styles.heroName} numberOfLines={1}>
              {user?.name ?? 'Minha conta'}
            </Text>
            <Text style={styles.heroEmail} numberOfLines={1}>
              {user?.email}
            </Text>
            <View style={styles.locationChip}>
              <Ionicons name="location-outline" size={14} color={colors.primary} />
              <Text style={styles.locationChipText}>
                {activeNeighborhood
                  ? `${activeNeighborhood.name} • São Caetano do Sul, SP`
                  : hasSavedCoordinates
                    ? 'GPS salvo • São Caetano do Sul, SP'
                    : 'São Caetano do Sul, SP'}
              </Text>
            </View>
          </View>
        </View>

        <Text style={styles.sectionLabel}>Preferências de Compra</Text>
        <View style={styles.card}>
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Nome da conta</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="Seu nome"
              placeholderTextColor={colors.textMuted}
              editable={!updateMutation.isPending}
            />
          </View>

          <View style={styles.divider} />

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Ponto de partida (São Caetano do Sul)</Text>
            <Text style={styles.helperText}>
              Usado para calcular a distância até cada mercado
            </Text>
            <View style={styles.neighborhoodGrid}>
              {SCS_NEIGHBORHOODS.map((neighborhood) => {
                const active = activeNeighborhood?.id === neighborhood.id;
                return (
                  <Pressable
                    key={neighborhood.id}
                    accessibilityRole="button"
                    style={[styles.neighborhoodChip, active && styles.presetChipActive]}
                    onPress={() => {
                      setDefaultLatitude(neighborhood.latitude);
                      setDefaultLongitude(neighborhood.longitude);
                      setLocationFeedback({
                        type: 'success',
                        text: `Bairro ${neighborhood.name} selecionado. Toque em "Salvar preferências".`,
                      });
                    }}
                  >
                    <Text
                      style={[
                        styles.neighborhoodChipText,
                        active && styles.presetChipTextActive,
                      ]}
                    >
                      {neighborhood.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              accessibilityRole="button"
              disabled={isLocating || updateMutation.isPending}
              style={({ pressed }) => [
                styles.gpsButton,
                (pressed || isLocating) && styles.buttonPressed,
              ]}
              onPress={() => {
                void handleUseGpsLocation();
              }}
            >
              {isLocating ? (
                <ActivityIndicator size="small" color={colors.tertiary} />
              ) : (
                <Ionicons name="locate-outline" size={18} color={colors.tertiary} />
              )}
              <Text style={styles.gpsButtonText}>
                {isLocating ? 'Obtendo localização...' : 'Usar minha localização (GPS)'}
              </Text>
            </Pressable>

            {locationFeedback ? (
              <Text
                style={[
                  styles.helperText,
                  locationFeedback.type === 'error' ? styles.errorText : styles.successText,
                ]}
              >
                {locationFeedback.text}
              </Text>
            ) : hasSavedCoordinates ? (
              <Text style={styles.caption}>
                {activeNeighborhood
                  ? `Origem atual: ${activeNeighborhood.name} (SCS)`
                  : `Origem GPS: ${defaultLatitude?.toFixed(4)}, ${defaultLongitude?.toFixed(4)}`}
              </Text>
            ) : null}
          </View>

          <View style={styles.divider} />

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Raio de busca</Text>
            <Text style={styles.helperText}>Distância máxima entre mercados</Text>
            <View style={styles.presetRow}>
              {RADIUS_PRESETS.map((km) => {
                const active = currentRadiusNum !== null && Math.abs(currentRadiusNum - km) < 0.01;
                return (
                  <Pressable
                    key={km}
                    accessibilityRole="button"
                    style={[styles.presetChip, active && styles.presetChipActive]}
                    onPress={() => setMaxRadiusKm(formatDecimal(km))}
                  >
                    <Text style={[styles.presetChipText, active && styles.presetChipTextActive]}>
                      {km} km
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.twoColRow}>
            <View style={styles.colField}>
              <Text style={styles.label}>Custo / km (R$)</Text>
              <TextInput
                style={styles.input}
                value={costPerKm}
                onChangeText={setCostPerKm}
                keyboardType="decimal-pad"
                placeholder="1,50"
                placeholderTextColor={colors.textMuted}
                editable={!updateMutation.isPending}
              />
            </View>
            <View style={styles.colField}>
              <Text style={styles.label}>Raio (km)</Text>
              <TextInput
                style={styles.input}
                value={maxRadiusKm}
                onChangeText={setMaxRadiusKm}
                keyboardType="decimal-pad"
                placeholder="5,00"
                placeholderTextColor={colors.textMuted}
                editable={!updateMutation.isPending}
              />
            </View>
          </View>

          <View style={styles.twoColRow}>
            <View style={styles.colField}>
              <Text style={styles.label}>Tempo / min (R$)</Text>
              <TextInput
                style={styles.input}
                value={timePenaltyPerMin}
                onChangeText={setTimePenaltyPerMin}
                keyboardType="decimal-pad"
                placeholder="0,00"
                placeholderTextColor={colors.textMuted}
                editable={!updateMutation.isPending}
              />
            </View>
            <View style={styles.colField}>
              <Text style={styles.label}>Econ. mín. (R$)</Text>
              <TextInput
                style={styles.input}
                value={minSplitSavings}
                onChangeText={setMinSplitSavings}
                keyboardType="decimal-pad"
                placeholder="20,00"
                placeholderTextColor={colors.textMuted}
                editable={!updateMutation.isPending}
              />
            </View>
          </View>

          {formFeedback ? (
            <View
              style={[
                styles.badge,
                formFeedback.type === 'success' ? styles.successBadge : styles.errorBadge,
              ]}
            >
              <Ionicons
                name={
                  formFeedback.type === 'success'
                    ? 'checkmark-circle-outline'
                    : 'alert-circle-outline'
                }
                size={18}
                color={formFeedback.type === 'success' ? colors.primary : colors.error}
              />
              <Text
                style={[
                  styles.badgeText,
                  formFeedback.type === 'success' ? styles.successText : styles.errorText,
                ]}
              >
                {formFeedback.text}
              </Text>
            </View>
          ) : null}

          <Pressable
            accessibilityRole="button"
            disabled={updateMutation.isPending}
            style={({ pressed }) => [
              styles.primaryButton,
              (pressed || updateMutation.isPending) && styles.buttonPressed,
            ]}
            onPress={handleSave}
          >
            {updateMutation.isPending ? (
              <ActivityIndicator color={colors.surface} />
            ) : (
              <Text style={styles.primaryButtonText}>Salvar preferências</Text>
            )}
          </Pressable>
        </View>

        <Text style={styles.sectionLabel}>Conta & Sistema</Text>
        <View style={styles.card}>
          <View style={styles.infoRow}>
            <View style={styles.infoIconCircle}>
              <Ionicons name="server-outline" size={20} color={colors.primary} />
            </View>
            <View style={styles.infoTextGroup}>
              <Text style={styles.infoTitle}>Conexão com a API</Text>
              <Text style={styles.caption} numberOfLines={1}>
                {env.apiBaseUrl}
              </Text>
            </View>
            {healthQuery.isLoading || healthQuery.isFetching ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <View
                style={[
                  styles.statusPill,
                  isHealthy ? styles.successBadge : styles.errorBadge,
                ]}
              >
                <Text
                  style={[
                    styles.statusPillText,
                    isHealthy ? styles.successText : styles.errorText,
                  ]}
                >
                  {isHealthy ? 'Online' : 'Offline'}
                </Text>
              </View>
            )}
          </View>

          <Pressable
            accessibilityRole="button"
            style={({ pressed }) => [styles.secondaryButton, pressed && styles.buttonPressed]}
            onPress={() => {
              void healthQuery.refetch();
            }}
          >
            <Ionicons name="refresh-outline" size={18} color={colors.primary} />
            <Text style={styles.secondaryButtonText}>Testar conexão</Text>
          </Pressable>

          <View style={styles.divider} />

          <View style={styles.infoRow}>
            <View style={styles.infoIconNeutral}>
              <Ionicons name="information-circle-outline" size={20} color={colors.textSecondary} />
            </View>
            <Text style={styles.infoTitle}>Sobre o NuhMercado</Text>
            <View style={styles.versionPill}>
              <Text style={styles.versionText}>v1.0.0</Text>
            </View>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          style={({ pressed }) => [styles.logoutButton, pressed && styles.buttonPressed]}
          onPress={() => {
            void signOut();
          }}
        >
          <Ionicons name="log-out-outline" size={20} color={colors.error} />
          <Text style={styles.logoutButtonText}>Sair da conta</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: colors.background,
  },
  container: {
    paddingHorizontal: spacing.md,
    gap: spacing.md,
    paddingBottom: spacing.xl,
  },
  topHeader: {
    gap: 2,
  },
  pageTitle: {
    color: colors.text,
    fontFamily: fonts.extraBold,
    fontSize: typography.heading,
    letterSpacing: -0.5,
    marginTop: spacing.xs,
  },
  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.xl,
    padding: spacing.md + 4,
    gap: spacing.md,
    ...shadows.card,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: colors.surface,
    fontFamily: fonts.extraBold,
    fontSize: typography.title,
  },
  heroTextGroup: {
    flex: 1,
    gap: 3,
  },
  heroName: {
    color: colors.text,
    fontFamily: fonts.extraBold,
    fontSize: typography.title - 2,
  },
  heroEmail: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption + 1,
  },
  locationChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    backgroundColor: colors.primarySoft,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
    marginTop: 4,
  },
  locationChipText: {
    color: colors.primary,
    fontFamily: fonts.bold,
    fontSize: typography.micro,
  },
  sectionLabel: {
    color: colors.textSecondary,
    fontFamily: fonts.bold,
    fontSize: typography.caption + 1,
    marginTop: spacing.xs,
    marginBottom: -spacing.xs,
    paddingHorizontal: 2,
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
  divider: {
    height: 1,
    backgroundColor: colors.border,
  },
  fieldGroup: {
    gap: 6,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: spacing.sm + 2,
  },
  colField: {
    flex: 1,
    gap: 6,
  },
  label: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  helperText: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
  },
  caption: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.micro,
  },
  presetRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: 4,
  },
  presetChip: {
    flex: 1,
    minHeight: 46,
    borderRadius: radius.pill,
    backgroundColor: colors.background,
    borderColor: colors.borderStrong,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetChipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  presetChipText: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  presetChipTextActive: {
    color: colors.primary,
  },
  neighborhoodGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs + 4,
    marginTop: 4,
  },
  neighborhoodChip: {
    minHeight: 42,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.background,
    borderColor: colors.borderStrong,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  neighborhoodChipText: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.caption + 1,
  },
  gpsButton: {
    marginTop: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.tertiarySoft,
    borderRadius: radius.md,
    minHeight: 46,
    paddingHorizontal: spacing.md,
  },
  gpsButtonText: {
    color: colors.tertiary,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  input: {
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
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  successBadge: {
    backgroundColor: colors.primarySoft,
  },
  errorBadge: {
    backgroundColor: colors.errorBackground,
  },
  badgeText: {
    flex: 1,
    fontFamily: fonts.semiBold,
    fontSize: typography.caption + 1,
  },
  successText: {
    color: colors.primary,
  },
  errorText: {
    color: colors.error,
  },
  primaryButton: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xs,
  },
  primaryButtonText: {
    color: colors.surface,
    fontFamily: fonts.bold,
    fontSize: typography.bodyLarge,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
  },
  infoIconCircle: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoIconNeutral: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoTextGroup: {
    flex: 1,
    gap: 1,
  },
  infoTitle: {
    flex: 1,
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  statusPill: {
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
  },
  statusPillText: {
    fontFamily: fonts.bold,
    fontSize: typography.micro,
  },
  versionPill: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
  },
  versionText: {
    color: colors.textSecondary,
    fontFamily: fonts.bold,
    fontSize: typography.micro,
  },
  secondaryButton: {
    flexDirection: 'row',
    gap: 6,
    backgroundColor: colors.background,
    borderColor: colors.primaryMuted,
    borderWidth: 1.5,
    borderRadius: radius.md,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    color: colors.primary,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  logoutButton: {
    flexDirection: 'row',
    gap: spacing.xs + 2,
    backgroundColor: colors.surface,
    borderColor: colors.errorBorder,
    borderWidth: 1.5,
    borderRadius: radius.md,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xs,
  },
  logoutButtonText: {
    color: colors.error,
    fontFamily: fonts.bold,
    fontSize: typography.bodyLarge,
  },
  buttonPressed: {
    opacity: 0.82,
  },
});
