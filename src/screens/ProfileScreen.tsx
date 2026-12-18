import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
import { fetchApiHealth } from '../api/healthApi';
import { ApiError } from '../api/httpClient';
import { updateMyProfile } from '../api/userApi';
import { useAuth } from '../auth/AuthContext';
import { env } from '../config/env';
import { colors, radius, spacing, typography } from '../theme/tokens';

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

export function ProfileScreen() {
  const { user, setUser, signOut } = useAuth();
  const queryClient = useQueryClient();

  const [name, setName] = useState(user?.name ?? '');
  const [costPerKm, setCostPerKm] = useState(formatDecimal(user?.costPerKm));
  const [timePenaltyPerMin, setTimePenaltyPerMin] = useState(formatDecimal(user?.timePenaltyPerMin));
  const [maxRadiusKm, setMaxRadiusKm] = useState(formatDecimal(user?.maxRadiusKm));
  const [minSplitSavings, setMinSplitSavings] = useState(formatDecimal(user?.minSplitSavings));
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
  }, [user]);

  const updateMutation = useMutation({
    mutationFn: updateMyProfile,
    onSuccess: (updatedUser) => {
      setUser(updatedUser);
      queryClient.setQueryData(['my-profile'], updatedUser);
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
    });
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.card}>
          <Text style={styles.title}>{user?.name ?? 'Minha conta'}</Text>
          <Text style={styles.body}>{user?.email}</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.subtitle}>Preferências de cálculo</Text>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Nome</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="Seu nome"
              placeholderTextColor={colors.textSecondary}
              editable={!updateMutation.isPending}
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Custo por km (R$)</Text>
            <TextInput
              style={styles.input}
              value={costPerKm}
              onChangeText={setCostPerKm}
              keyboardType="decimal-pad"
              placeholder="1,50"
              placeholderTextColor={colors.textSecondary}
              editable={!updateMutation.isPending}
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Penalidade por minuto (R$)</Text>
            <TextInput
              style={styles.input}
              value={timePenaltyPerMin}
              onChangeText={setTimePenaltyPerMin}
              keyboardType="decimal-pad"
              placeholder="0,00"
              placeholderTextColor={colors.textSecondary}
              editable={!updateMutation.isPending}
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Raio máximo de busca (km)</Text>
            <TextInput
              style={styles.input}
              value={maxRadiusKm}
              onChangeText={setMaxRadiusKm}
              keyboardType="decimal-pad"
              placeholder="5,00"
              placeholderTextColor={colors.textSecondary}
              editable={!updateMutation.isPending}
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Economia mínima p/ dividir compra (R$)</Text>
            <TextInput
              style={styles.input}
              value={minSplitSavings}
              onChangeText={setMinSplitSavings}
              keyboardType="decimal-pad"
              placeholder="20,00"
              placeholderTextColor={colors.textSecondary}
              editable={!updateMutation.isPending}
            />
          </View>

          {formFeedback ? (
            <View
              style={[
                styles.badge,
                formFeedback.type === 'success' ? styles.successBadge : styles.errorBadge,
              ]}
            >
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
              styles.button,
              (pressed || updateMutation.isPending) && styles.buttonPressed,
            ]}
            onPress={handleSave}
          >
            {updateMutation.isPending ? (
              <ActivityIndicator color={colors.surface} />
            ) : (
              <Text style={styles.buttonText}>Salvar preferências</Text>
            )}
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.subtitle}>Status da conexão com a API</Text>
          <Text style={styles.caption}>Endpoint: {env.apiBaseUrl}/api/v1/health</Text>

          {healthQuery.isLoading || healthQuery.isFetching ? (
            <View style={styles.statusRow}>
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.body}>Verificando conexão...</Text>
            </View>
          ) : healthQuery.isError ? (
            <View style={[styles.badge, styles.errorBadge]}>
              <Text style={[styles.badgeText, styles.errorText]}>
                Desconectado: {healthQuery.error instanceof Error ? healthQuery.error.message : 'Erro desconhecido'}
              </Text>
            </View>
          ) : (
            <View style={[styles.badge, isHealthy ? styles.successBadge : styles.errorBadge]}>
              <Text style={[styles.badgeText, isHealthy ? styles.successText : styles.errorText]}>
                {healthQuery.data?.service} • {healthQuery.data?.status}
              </Text>
            </View>
          )}

          <Pressable
            accessibilityRole="button"
            style={({ pressed }) => [styles.secondaryButton, pressed && styles.buttonPressed]}
            onPress={() => {
              void healthQuery.refetch();
            }}
          >
            <Text style={styles.secondaryButtonText}>Testar conexão</Text>
          </Pressable>
        </View>

        <Pressable
          accessibilityRole="button"
          style={({ pressed }) => [styles.logoutButton, pressed && styles.buttonPressed]}
          onPress={() => {
            void signOut();
          }}
        >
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
    padding: spacing.md,
    gap: spacing.md,
    paddingBottom: spacing.xl,
  },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.lg,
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
  fieldGroup: {
    gap: spacing.xs,
  },
  label: {
    color: colors.text,
    fontSize: typography.body,
    fontWeight: '600',
  },
  input: {
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    minHeight: 48,
    fontSize: typography.body,
    color: colors.text,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  badge: {
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  successBadge: {
    backgroundColor: colors.successBackground,
  },
  errorBadge: {
    backgroundColor: colors.errorBackground,
  },
  badgeText: {
    fontSize: typography.body,
    fontWeight: '600',
  },
  successText: {
    color: colors.primary,
  },
  errorText: {
    color: colors.error,
  },
  button: {
    marginTop: spacing.xs,
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButton: {
    marginTop: spacing.xs,
    backgroundColor: colors.background,
    borderColor: colors.primary,
    borderWidth: 1,
    borderRadius: radius.sm,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutButton: {
    backgroundColor: colors.errorBackground,
    borderColor: colors.error,
    borderWidth: 1,
    borderRadius: radius.sm,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonPressed: {
    opacity: 0.85,
  },
  buttonText: {
    color: colors.surface,
    fontSize: typography.body,
    fontWeight: '700',
  },
  secondaryButtonText: {
    color: colors.primary,
    fontSize: typography.body,
    fontWeight: '700',
  },
  logoutButtonText: {
    color: colors.error,
    fontSize: typography.body,
    fontWeight: '700',
  },
});
