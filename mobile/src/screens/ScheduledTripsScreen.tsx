import React from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { CalendarDays, Clock3, MapPin, Trash2 } from 'lucide-react-native';
import { ScreenContainer } from '../components/ScreenContainer';
import { ScreenHeader } from '../components/ScreenHeader';
import { AccessibleText } from '../components/AccessibleText';
import { AccessibleButton } from '../components/AccessibleButton';
import { Card } from '../components/Card';
import { Icon } from '../components/Icon';
import { InlineMessage } from '../components/InlineMessage';
import { useAccessibility } from '../contexts/AccessibilityContext';
import { useStatusBarStyle } from '../hooks/useStatusBarStyle';
import { AppStackParamList } from '../navigation/types';
import { scheduleService, ScheduledTrip } from '../services/schedule/scheduleService';

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full' }).format(new Date(iso));
}

function formatTime(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', { timeStyle: 'short' }).format(new Date(iso));
}

export function ScheduledTripsScreen() {
  const { t } = useTranslation();
  const { theme, announce } = useAccessibility();
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const [trips, setTrips] = React.useState<ScheduledTrip[]>([]);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);
  useStatusBarStyle('light');

  const load = React.useCallback(async () => {
    const items = await scheduleService.list().catch(() => []);
    setTrips(items);
  }, []);

  useFocusEffect(
    React.useCallback(() => {
      void load();
    }, [load]),
  );

  function confirmDelete(trip: ScheduledTrip) {
    Alert.alert(
      t('schedule.deleteTitle'),
      t('schedule.deleteMessage', { destination: trip.destination }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => {
            void (async () => {
              setDeletingId(trip.id);
              try {
                await scheduleService.cancel(trip.id);
                await load();
                announce(t('schedule.deletedAnnounce'), { haptic: 'success' });
              } catch {
                Alert.alert(t('schedule.deleteTitle'), t('schedule.deleteError'));
              } finally {
                setDeletingId(null);
              }
            })();
          },
        },
      ],
    );
  }

  return (
    <ScreenContainer
      scroll
      header={
        <ScreenHeader
          title={t('schedule.scheduledTripsTitle')}
          subtitle={t('schedule.scheduledTripsSubtitle')}
          onBack={() => navigation.goBack()}
        />
      }
    >
      {trips.length === 0 ? (
        <InlineMessage message={t('schedule.noSavedTrips')} tone="info" />
      ) : (
        <View style={styles.list}>
          {trips.map((trip) => (
            <Card key={trip.id} style={styles.card}>
              <View style={styles.headingRow}>
                <Icon icon={CalendarDays} size={22} color={theme.colors.primary} />
                <View style={styles.flex}>
                  <AccessibleText variant="subtitle" weight="extrabold">
                    {trip.destination}
                  </AccessibleText>
                  <AccessibleText variant="caption" color={theme.colors.textSecondary}>
                    {formatDate(trip.startsAt)}
                  </AccessibleText>
                </View>
              </View>

              <View style={styles.detailRow}>
                <Icon icon={Clock3} size={18} color={theme.colors.primary} />
                <AccessibleText variant="body" weight="bold">{formatTime(trip.startsAt)}</AccessibleText>
              </View>

              <View style={styles.detailRow}>
                <Icon icon={MapPin} size={18} color={theme.colors.primary} />
                <View style={styles.flex}>
                  <AccessibleText variant="caption" color={theme.colors.textSecondary}>{t('schedule.meetingPoint')}</AccessibleText>
                  <AccessibleText variant="body" weight="semibold">{trip.meetingPointLabel}</AccessibleText>
                </View>
              </View>

              <View style={[styles.ruleBox, { backgroundColor: theme.colors.surfaceAlt }]}> 
                <AccessibleText variant="caption" color={theme.colors.textSecondary}>
                  {t('schedule.alertRule', { radius: trip.radiusMeters })}
                </AccessibleText>
              </View>

              <AccessibleButton
                label={t('schedule.deleteScheduledTrip')}
                icon={Trash2}
                variant="secondary"
                loading={deletingId === trip.id}
                onPress={() => confirmDelete(trip)}
              />
            </Card>
          ))}
        </View>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  list: { gap: 12 },
  card: { padding: 14, gap: 12 },
  headingRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  detailRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  ruleBox: { borderRadius: 12, padding: 10 },
  flex: { flex: 1 },
});
