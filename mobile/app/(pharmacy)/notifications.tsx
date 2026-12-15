import React, { useEffect } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Bell, CheckCheck } from 'lucide-react-native';
import { extractApiErrorMessage } from '../../src/api/client';
import { PrimaryButton } from '../../src/components/PrimaryButton';
import { StatusBanner } from '../../src/components/StatusBanner';
import {
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
  useNotificationsQuery,
} from '../../src/hooks/useCustomerQueries';
import { useAuth } from '../../src/store/auth.store';
import type { NotificationItem } from '../../src/types/customer.types';
import { colors } from '../../src/theme/colors';
import { radius, spacing } from '../../src/theme/spacing';
import { typography } from '../../src/theme/typography';

export default function PharmacyNotificationsScreen() {
  const router = useRouter();
  const { setUnreadCount } = useAuth();
  const notificationsQuery = useNotificationsQuery();
  const markReadMutation = useMarkNotificationReadMutation();
  const markAllMutation = useMarkAllNotificationsReadMutation();

  const items = notificationsQuery.data ?? [];
  const unreadCount = items.filter((n) => n.is_read === 0).length;

  useEffect(() => {
    if (notificationsQuery.data) {
      setUnreadCount(unreadCount);
    }
  }, [notificationsQuery.data, unreadCount, setUnreadCount]);

  const handleNotificationPress = (item: NotificationItem) => {
    if (item.is_read === 0) {
      void markReadMutation.mutateAsync(item.id);
    }
    const text = `${item.title} ${item.message}`.toLowerCase();
    if (text.includes('dispute')) {
      router.push('/(pharmacy)/disputes');
    } else if (text.includes('reservation') || text.includes('pickup')) {
      router.push('/(pharmacy)/reservations');
    } else if (text.includes('branch') || text.includes('registration')) {
      router.push('/(pharmacy)/branches');
    } else if (text.includes('stock') || text.includes('inventory')) {
      router.push('/(pharmacy)/inventory');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <View style={styles.topBar}>
        <View style={styles.countRow}>
          <Bell size={18} color={colors.primary} />
          <Text style={styles.countText}>{unreadCount} unread</Text>
        </View>
        <PrimaryButton
          title="Mark All Read"
          variant="outline"
          disabled={unreadCount === 0}
          loading={markAllMutation.isPending}
          onPress={() => void markAllMutation.mutateAsync()}
          icon={<CheckCheck size={16} color={colors.text} />}
        />
      </View>

      {notificationsQuery.isLoading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : notificationsQuery.isError ? (
        <View style={styles.errorBox}>
          <StatusBanner
            variant="error"
            message={extractApiErrorMessage(
              notificationsQuery.error,
              'Could not load notifications.'
            )}
          />
          <PrimaryButton title="Retry" onPress={() => void notificationsQuery.refetch()} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshing={notificationsQuery.isRefetching}
          onRefresh={() => void notificationsQuery.refetch()}
          renderItem={({ item }) => {
            const isUnread = item.is_read === 0;
            return (
              <Pressable
                onPress={() => handleNotificationPress(item)}
                style={[styles.card, isUnread && styles.unreadCard]}
              >
                <View style={styles.cardHeader}>
                  <Text style={styles.title}>{item.title}</Text>
                  {isUnread ? <View style={styles.dot} /> : null}
                </View>
                <Text style={styles.message}>{item.message}</Text>
                <Text style={styles.time}>
                  {new Date(item.created_at).toLocaleString()}
                </Text>
              </Pressable>
            );
          }}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>No operational notifications yet.</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  countRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  countText: {
    ...typography.h3,
    color: colors.text,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBox: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  listContent: {
    padding: spacing.lg,
    flexGrow: 1,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    marginBottom: spacing.md,
    gap: spacing.xs,
  },
  unreadCard: {
    borderColor: colors.primary,
    backgroundColor: '#F0FDFA',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  title: {
    ...typography.h3,
    color: colors.text,
    flex: 1,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  message: {
    ...typography.body,
    color: colors.textSecondary,
  },
  time: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: 2,
  },
  emptyBox: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.xl,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
  },
  emptyText: {
    ...typography.body,
    color: colors.textMuted,
  },
});
