import React from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { BarChart3, Clock3, Route, Search, Trash2 } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ScreenContainer } from '../components/ScreenContainer';
import { ScreenHeader } from '../components/ScreenHeader';
import { AccessibleText } from '../components/AccessibleText';
import { AccessibleButton } from '../components/AccessibleButton';
import { Card } from '../components/Card';
import { Icon } from '../components/Icon';
import { useAccessibility } from '../contexts/AccessibilityContext';
import { useAuth } from '../hooks/useAuth';
import { useSearchHistory } from '../hooks/useSearchHistory';
import { useStatusBarStyle } from '../hooks/useStatusBarStyle';
import { tripFeedbackRepository } from '../database/repositories/tripFeedbackRepository';
import { tripPerformanceRepository, TripPerformanceReport } from '../database/repositories/tripPerformanceRepository';
import { AppStackParamList } from '../navigation/types';
import { playClickSound } from '../services/feedback/clickService';

function formatMonth(): string {
  return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(new Date());
}

export function HistoryScreen() {
  const { t } = useTranslation();
  const { theme, announce } = useAccessibility();
  const { user } = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const { history, clearHistory, isClearingHistory } = useSearchHistory();
  const [report, setReport] = React.useState<TripPerformanceReport>({ tripCount: 0, averageDurationMinutes: 0 });
  const [busy, setBusy] = React.useState(false);
  useStatusBarStyle('light');

  useFocusEffect(
    React.useCallback(() => {
      let active = true;
      void tripPerformanceRepository.getReport().then((value) => {
        if (active) setReport(value);
      }).catch(() => undefined);
      return () => { active = false; };
    }, []),
  );

  function confirmClearHistory() {
    Alert.alert(t('history.clearConfirmTitle'), t('history.clearConfirmMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('history.clearAll'),
        style: 'destructive',
        onPress: () => {
          void (async () => {
            setBusy(true);
            try {
              await clearHistory();
              if (user?.id) await tripFeedbackRepository.clearByUser(user.id);
              await tripPerformanceRepository.clear();
              setReport({ tripCount: 0, averageDurationMinutes: 0 });
              announce(t('history.cleared'), { haptic: 'success' });
            } catch {
              Alert.alert(t('history.clearAll'), t('history.clearError'));
            } finally {
              setBusy(false);
            }
          })();
        },
      },
    ]);
  }

  const hasAnything = history.length > 0 || report.tripCount > 0;

  return (
    <ScreenContainer scroll header={<ScreenHeader title={t('history.title')} subtitle={t('history.subtitle')} />}>
      <View style={styles.buttons}>
        <AccessibleButton
          label={t('history.completedButton')}
          icon={Route}
          size="lg"
          onPress={() => { playClickSound(); navigation.navigate('CompletedTrips'); }}
        />
        <AccessibleButton
          label={t('history.consultedButton')}
          icon={Search}
          size="lg"
          variant="secondary"
          onPress={() => { playClickSound(); navigation.navigate('ConsultedTrips'); }}
        />
      </View>

      <Card style={styles.performanceCard}>
        <View style={styles.heading}>
          <Icon icon={BarChart3} size={22} color={theme.colors.primary} />
          <AccessibleText variant="subtitle" weight="extrabold">{t('history.performanceTitle')}</AccessibleText>
        </View>
        <AccessibleText variant="caption" color={theme.colors.textSecondary}>
          {t('history.performanceSubtitle', { month: formatMonth() })}
        </AccessibleText>
        <View style={styles.metricRow}>
          <View style={styles.metric}>
            <Icon icon={BarChart3} size={20} color={theme.colors.primary} />
            <AccessibleText variant="body" weight="bold">{t('history.performanceTrips', { count: report.tripCount })}</AccessibleText>
          </View>
          <View style={styles.metric}>
            <Icon icon={Clock3} size={20} color={theme.colors.primary} />
            <AccessibleText variant="body" weight="bold">{t('history.performanceAverage', { minutes: report.averageDurationMinutes })}</AccessibleText>
          </View>
        </View>
      </Card>

      {hasAnything ? (
        <AccessibleButton
          label={t('history.clearAll')}
          icon={Trash2}
          variant="secondary"
          onPress={confirmClearHistory}
          loading={busy || isClearingHistory}
          style={styles.clearButton}
        />
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  buttons: { gap: 12, marginBottom: 16 },
  performanceCard: { padding: 14, gap: 10, marginBottom: 16 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  metricRow: { gap: 10 },
  metric: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  clearButton: { marginBottom: 16 },
});
