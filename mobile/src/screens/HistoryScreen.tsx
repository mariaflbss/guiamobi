import React from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { View, StyleSheet } from 'react-native';
import { BarChart3, Clock3, Flag, MessageSquareText, Star, Trash2 } from 'lucide-react-native';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ScreenContainer } from '../components/ScreenContainer';
import { ScreenHeader } from '../components/ScreenHeader';
import { AccessibleText } from '../components/AccessibleText';
import { RecentRouteRow } from '../components/RecentRouteRow';
import { AccessibleButton } from '../components/AccessibleButton';
import { Card } from '../components/Card';
import { Icon } from '../components/Icon';
import { useAccessibility } from '../contexts/AccessibilityContext';
import { useAuth } from '../hooks/useAuth';
import { useSearchHistory } from '../hooks/useSearchHistory';
import { useStatusBarStyle } from '../hooks/useStatusBarStyle';
import { AppStackParamList } from '../navigation/types';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';
import { SearchHistoryItem } from '../types/favorites';
import { tripFeedbackRepository, TripFeedbackRecord } from '../database/repositories/tripFeedbackRepository';
import { tripPerformanceRepository, TripPerformanceReport } from '../database/repositories/tripPerformanceRepository';

export function HistoryScreen() {
  const { t } = useTranslation();
  const { theme, announce } = useAccessibility();
  const { user } = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const { history, clearHistory, isClearingHistory } = useSearchHistory();
  const [feedback, setFeedback] = React.useState<TripFeedbackRecord[]>([]);
  const [performanceReport, setPerformanceReport] = React.useState<TripPerformanceReport>({ tripCount: 0, averageDurationMinutes: 0 });
  useStatusBarStyle('light');

  useFocusEffect(
    React.useCallback(() => {
      let active = true;
      const feedbackPromise = user?.id
        ? tripFeedbackRepository.listByUser(user.id)
        : Promise.resolve<TripFeedbackRecord[]>([]);

      Promise.all([feedbackPromise, tripPerformanceRepository.getReport()])
        .then(([items, report]) => {
          if (!active) return;
          setFeedback(items);
          setPerformanceReport(report);
        })
        .catch(() => {
          if (!active) return;
          setFeedback([]);
          setPerformanceReport({ tripCount: 0, averageDurationMinutes: 0 });
        });
      return () => { active = false; };
    }, [user?.id]),
  );

  function repeat(item: SearchHistoryItem) {
    navigation.navigate('RoutesFound', {
      origin: { label: item.originLabel, latitude: item.originLatitude, longitude: item.originLongitude },
      destination: { label: item.destinationLabel, latitude: item.destinationLatitude, longitude: item.destinationLongitude },
      historyId: item.id,
    });
  }

  function confirmClearHistory() {
    Alert.alert(t('history.clearConfirmTitle'), t('history.clearConfirmMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('history.clearAll'),
        style: 'destructive',
        onPress: () => {
          void clearHistory()
            .then(() => announce(t('history.cleared'), { haptic: 'success' }))
            .catch(() => Alert.alert(t('history.clearAll'), t('history.clearError')));
        },
      },
    ]);
  }

  return (
    <ScreenContainer scroll header={<ScreenHeader title={t('history.title')} subtitle={t('history.subtitle')} />}>
      {performanceReport.tripCount > 0 ? (
        <Card style={styles.performanceCard}>
          <View style={styles.sectionHeading}>
            <Icon icon={BarChart3} size={22} color={theme.colors.primary} />
            <AccessibleText variant="subtitle" weight="extrabold">{t('history.performanceTitle')}</AccessibleText>
          </View>
          <AccessibleText variant="caption" color={theme.colors.textSecondary}>
            {t('history.performanceSubtitle')}
          </AccessibleText>
          <View style={styles.performanceRow}>
            <View style={styles.performanceMetric}>
              <Icon icon={BarChart3} size={20} color={theme.colors.primary} />
              <AccessibleText variant="body" weight="bold">
                {t('history.performanceTrips', { count: performanceReport.tripCount })}
              </AccessibleText>
            </View>
            <View style={styles.performanceMetric}>
              <Icon icon={Clock3} size={20} color={theme.colors.primary} />
              <AccessibleText variant="body" weight="bold">
                {t('history.performanceAverage', { minutes: performanceReport.averageDurationMinutes })}
              </AccessibleText>
            </View>
          </View>
          <AccessibleText variant="caption" color={theme.colors.textSecondary}>
            {t('history.performancePrivacy')}
          </AccessibleText>
        </Card>
      ) : null}

      {feedback.length > 0 ? (
        <View style={styles.feedbackSection}>
          <AccessibleText variant="subtitle" weight="extrabold">Avaliações e relatos</AccessibleText>
          <AccessibleText variant="caption" color={theme.colors.textSecondary}>
            Suas observações e problemas registrados nas viagens ficam aqui para consulta posterior.
          </AccessibleText>
          {feedback.map((item) => (
            <Card key={item.id} style={styles.feedbackCard}>
              <AccessibleText variant="subtitle" weight="extrabold">{item.placeName}</AccessibleText>
              <AccessibleText variant="caption" color={theme.colors.textSecondary}>
                {item.lineCode} · {item.lineName} · {new Date(item.createdAt).toLocaleString()}
              </AccessibleText>
              {item.rating ? (
                <View style={styles.detailRow}>
                  <Icon icon={Star} size={18} color={theme.colors.warningStrong} fill={theme.colors.warningStrong} />
                  <AccessibleText variant="body" weight="bold">Avaliação: {item.rating}/5</AccessibleText>
                </View>
              ) : null}
              {item.note ? (
                <View style={styles.detailBlock}>
                  <View style={styles.detailRow}>
                    <Icon icon={MessageSquareText} size={18} color={theme.colors.primary} />
                    <AccessibleText variant="body" weight="bold">Observação</AccessibleText>
                  </View>
                  <AccessibleText variant="body" color={theme.colors.textSecondary}>{item.note}</AccessibleText>
                </View>
              ) : null}
              {item.problemType ? (
                <View style={styles.detailBlock}>
                  <View style={styles.detailRow}>
                    <Icon icon={Flag} size={18} color={theme.colors.error} />
                    <AccessibleText variant="body" weight="bold">Relato: {item.problemType}</AccessibleText>
                  </View>
                  {item.problemDescription ? <AccessibleText variant="body" color={theme.colors.textSecondary}>{item.problemDescription}</AccessibleText> : null}
                  {item.problemPhotoUri ? <AccessibleText variant="caption" color={theme.colors.textSecondary}>Foto anexada.</AccessibleText> : null}
                  {item.problemAudioUri ? <AccessibleText variant="caption" color={theme.colors.textSecondary}>Áudio anexado.</AccessibleText> : null}
                </View>
              ) : null}
            </Card>
          ))}
        </View>
      ) : null}

      {history.length > 0 ? (
        <View style={styles.clearAction}>
          <AccessibleButton label={t('history.clearAll')} icon={Trash2} variant="secondary" onPress={confirmClearHistory} loading={isClearingHistory} />
        </View>
      ) : null}
      {history.length === 0 ? (
        <AccessibleText variant="body" color={theme.colors.textSecondary}>{t('history.empty')}</AccessibleText>
      ) : (
        history.map((item) => <RecentRouteRow key={item.id} item={item} onPress={() => repeat(item)} hint={t('history.selectHint')} />)
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  performanceCard: { padding: 14, gap: 10, marginBottom: 14 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  performanceRow: { gap: 10 },
  performanceMetric: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  feedbackSection: { gap: 10, marginBottom: 14 },
  feedbackCard: { padding: 14, gap: 8 },
  detailBlock: { gap: 6 },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  clearAction: { marginBottom: 12 },
});
