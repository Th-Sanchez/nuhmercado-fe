import { useQuery } from '@tanstack/react-query';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { fetchApiHealth } from '../api/healthApi';
import { env } from '../config/env';
import { colors, radius, spacing, typography } from '../theme/tokens';

export function ProfileScreen() {
  const healthQuery = useQuery({
    queryKey: ['api-health'],
    queryFn: fetchApiHealth,
  });

  const isHealthy = healthQuery.data?.status === 'UP';

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>Perfil e preferências</Text>
        <Text style={styles.body}>
          O fluxo de login, cadastro e preferências de cálculo será conectado na próxima entrega.
        </Text>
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
          style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
          onPress={() => {
            void healthQuery.refetch();
          }}
        >
          <Text style={styles.buttonText}>Testar conexão</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    padding: spacing.md,
    gap: spacing.md,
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
    paddingVertical: 14,
    alignItems: 'center',
  },
  buttonPressed: {
    opacity: 0.85,
  },
  buttonText: {
    color: colors.surface,
    fontSize: typography.body,
    fontWeight: '700',
  },
});
