import React from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Alert, Image, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { BarChart3, Clock3, Frown, Meh, MessageSquareText, Smile, Trash2, Flag } from 'lucide-react-native';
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
import { SearchHistoryItem } from '../types/favorites';
import { tripFeedbackRepository, TripFeedbackRecord } from '../database/repositories/tripFeedbackRepository';
import { tripPerformanceRepository, TripPerformanceReport } from '../database/repositories/tripPerformanceRepository';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AppStackParamList } from '../navigation/types';
import { useNavigation } from '@react-navigation/native';
import { playClickSound } from '../services/feedback/clickService';

const FACE_LABELS = ['Não', 'Parcialmente', 'Sim'];
const FACE_ICONS = [Frown, Meh, Smile];
const RATING_LABELS = ['Ruim', 'Regular', 'Boa'];

type HistorySection = 'completed' | 'consulted';

function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso));
}

function formatMonth(): string {
  return new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
  }).format(new Date());
}

function RatingFace({ value }: { value: number | null }) {
  const { theme } = useAccessibility();
  const c = theme.colors;
  if (!value) {
    return <AccessibleText variant="caption" color={c.textSecondary}>Sem avaliação</AccessibleText>;
  }
  const index = Math.max(0, Math.min(2, value - 1));
  const IconComponent = FACE_ICONS[index];
  return (
    <View style={styles.faceValue}>
      <Icon icon={IconComponent} size={24} color={c.primary} />
      <AccessibleText variant="caption" weight="bold">{RATING_LABELS[index]}</AccessibleText>
    </View>
  );
}

function FaceValue({ value }: { value: number | null }) {
  const { theme } = useAccessibility();
  const c = theme.colors;
  if (!value) {
    return <AccessibleText variant="caption" color={c.textSecondary}>Não respondido</AccessibleText>;
  }
  const index = Math.max(0, Math.min(2, value - 1));
  const IconComponent = FACE_ICONS[index];
  return (
    <View style={styles.faceValue}>
      <Icon icon={IconComponent} size={22} color={c.primary} />
      <AccessibleText variant="caption" weight="bold">{FACE_LABELS[index]}</AccessibleText>
    </View>
  );
}

export function HistoryScreen() {
  const { t } = useTranslation();
  const { theme, announce } = useAccessibility();
  const { user } = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const { history, clearHistory, isClearingHistory } = useSearchHistory();
  const [section, setSection] = React.useState<HistorySection>('completed');
  const [feedback, setFeedback] = React.useState<TripFeedbackRecord[]>([]);
  const [performanceReport, setPerformanceReport] = React.useState<TripPerformanceReport>({ tripCount: 0, averageDurationMinutes: 0 });
  const [selectedReport, setSelectedReport] = React.useState<TripFeedbackRecord | null>(null);
  const [isClearingAll, setIsClearingAll] = React.useState(false);
  useStatusBarStyle('light');

  useFocusEffect(
    React.useCallback(() => {
      let active = true;
      const feedbackPromise = user?.id
        ? tripFeedbackRepository.listByUser(user.id, { limit: 10 })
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
    Alert.alert(
      t('history.clearConfirmTitle'),
      t('history.clearConfirmMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('history.clearAll'),
          style: 'destructive',
          onPress: () => {
            void (async () => {
              setIsClearingAll(true);
              try {
                await clearHistory();
                if (user?.id) await tripFeedbackRepository.clearByUser(user.id);
                await tripPerformanceRepository.clear();
                setFeedback([]);
                setPerformanceReport({ tripCount: 0, averageDurationMinutes: 0 });
                setSelectedReport(null);
                announce(t('history.cleared'), { haptic: 'success' });
              } catch {
                Alert.alert(t('history.clearAll'), t('history.clearError'));
              } finally {
                setIsClearingAll(false);
              }
            })();
          },
        },
      ],
    );
  }

  const hasAnything = history.length > 0 || feedback.length > 0 || performanceReport.tripCount > 0;
  const clearBusy = isClearingAll || isClearingHistory;

  return (
    <ScreenContainer scroll header={<ScreenHeader title={t('history.title')} subtitle={t('history.subtitle')} />}>
      <View style={styles.selector} accessibilityRole="tablist">
        {(['completed', 'consulted'] as const).map((item) => {
          const selected = section === item;
          const label = item === 'completed' ? t('history.completedButton') : t('history.consultedButton');
          return (
            <Pressable
              key={item}
              onPress={() => { playClickSound(); setSection(item); }}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected }}
              style={[
                styles.selectorButton,
                { borderColor: selected ? theme.colors.primary : theme.colors.border, backgroundColor: selected ? theme.colors.primarySoft : theme.colors.surface },
              ]}
            >
              <AccessibleText variant="body" weight="extrabold" color={selected ? theme.colors.primary : theme.colors.text}>
                {label}
              </AccessibleText>
            </Pressable>
          );
        })}
      </View>

      <Card style={styles.performanceCard}>
        <View style={styles.sectionHeading}>
          <Icon icon={BarChart3} size={22} color={theme.colors.primary} />
          <AccessibleText variant="subtitle" weight="extrabold">{t('history.performanceTitle')}</AccessibleText>
        </View>
        <AccessibleText variant="caption" color={theme.colors.textSecondary}>
          {t('history.performanceSubtitle', { month: formatMonth() })}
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

      {section === 'completed' ? (
        <View style={styles.section}>
          <AccessibleText variant="caption" color={theme.colors.textSecondary}>
            {t('history.completedMonthHint', { month: formatMonth() })}
          </AccessibleText>
          {feedback.length === 0 ? (
            <AccessibleText variant="body" color={theme.colors.textSecondary}>{t('history.emptyCompleted')}</AccessibleText>
          ) : (
            feedback.map((item) => (
              <Card key={item.id} style={styles.tripCard}>
                <AccessibleText variant="subtitle" weight="extrabold">
                  {item.originLabel} → {item.placeName}
                </AccessibleText>
                <AccessibleText variant="caption" color={theme.colors.textSecondary}>
                  {item.lineCode} · {item.lineName}
                </AccessibleText>

                <View style={styles.summaryGrid}>
                  <View style={styles.summaryItem}>
                    <AccessibleText variant="caption" color={theme.colors.textSecondary}>{t('history.ratingLabel')}</AccessibleText>
                    <RatingFace value={item.rating} />
                  </View>
                  <View style={styles.summaryItem}>
                    <AccessibleText variant="caption" color={theme.colors.textSecondary}>{t('history.durationLabel')}</AccessibleText>
                    <AccessibleText variant="body" weight="bold">
                      {item.durationMinutes != null ? `${item.durationMinutes} min` : '—'}
                    </AccessibleText>
                  </View>
                  <View style={styles.summaryItem}>
                    <AccessibleText variant="caption" color={theme.colors.textSecondary}>{t('history.stopsLabel')}</AccessibleText>
                    <AccessibleText variant="body" weight="bold">
                      {item.stopsCount != null ? String(item.stopsCount) : '—'}
                    </AccessibleText>
                  </View>
                </View>

                <View style={styles.noteRow}>
                  <Icon icon={MessageSquareText} size={18} color={theme.colors.primary} />
                  <View style={styles.flex}>
                    <AccessibleText variant="caption" color={theme.colors.textSecondary}>{t('history.observationLabel')}</AccessibleText>
                    <AccessibleText variant="body" weight="semibold">
                      {item.note?.trim() || t('history.noObservation')}
                    </AccessibleText>
                  </View>
                </View>

                <AccessibleButton
                  label={t('history.viewReport')}
                  icon={Flag}
                  variant="secondary"
                  onPress={() => { playClickSound(); setSelectedReport(item); }}
                />

                <AccessibleText variant="caption" color={theme.colors.textSecondary}>
                  {formatDateTime(item.arrivedAt)}
                </AccessibleText>
              </Card>
            ))
          )}
        </View>
      ) : (
        <View style={styles.section}>
          {history.length === 0 ? (
            <AccessibleText variant="body" color={theme.colors.textSecondary}>{t('history.emptyConsulted')}</AccessibleText>
          ) : (
            history.map((item) => (
              <RecentRouteRow key={item.id} item={item} onPress={() => repeat(item)} hint={t('history.selectHint')} />
            ))
          )}
        </View>
      )}

      {hasAnything ? (
        <AccessibleButton
          label={t('history.clearAll')}
          icon={Trash2}
          variant="secondary"
          onPress={confirmClearHistory}
          loading={clearBusy}
          style={styles.clearButton}
        />
      ) : null}

      <Modal
        visible={Boolean(selectedReport)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedReport(null)}
        accessibilityViewIsModal
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
            <ScrollView contentContainerStyle={styles.modalContent} showsVerticalScrollIndicator>
              <View style={styles.modalHeader}>
                <AccessibleText variant="heading" weight="extrabold">{t('history.reportTitle')}</AccessibleText>
                <Pressable
                  onPress={() => { playClickSound(); setSelectedReport(null); }}
                  accessibilityRole="button"
                  accessibilityLabel={t('common.close')}
                  style={styles.closeButton}
                >
                  <AccessibleText variant="button" weight="bold" color={theme.colors.primary}>×</AccessibleText>
                </Pressable>
              </View>

              {selectedReport ? (
                <>
                  <AccessibleText variant="body" weight="extrabold">
                    {selectedReport.originLabel} → {selectedReport.placeName}
                  </AccessibleText>
                  <AccessibleText variant="caption" color={theme.colors.textSecondary}>
                    {selectedReport.lineCode} · {selectedReport.lineName} · {formatDateTime(selectedReport.arrivedAt)}
                  </AccessibleText>

                  <View style={styles.modalSection}>
                    <AccessibleText variant="subtitle" weight="extrabold">{t('history.generalRating')}</AccessibleText>
                    <RatingFace value={selectedReport.rating} />
                  </View>

                  <View style={styles.modalSection}>
                    <AccessibleText variant="subtitle" weight="extrabold">{t('history.informationRating')}</AccessibleText>
                    <FaceValue value={selectedReport.informationAccuracy} />
                  </View>

                  <View style={styles.modalSection}>
                    <AccessibleText variant="subtitle" weight="extrabold">{t('history.alertRating')}</AccessibleText>
                    <FaceValue value={selectedReport.alertHelpfulness} />
                  </View>

                  <View style={styles.modalSection}>
                    <AccessibleText variant="subtitle" weight="extrabold">{t('history.observationLabel')}</AccessibleText>
                    <AccessibleText variant="body" color={theme.colors.textSecondary}>
                      {selectedReport.note?.trim() || t('history.noObservation')}
                    </AccessibleText>
                  </View>

                  <View style={styles.modalSection}>
                    <AccessibleText variant="subtitle" weight="extrabold">{t('history.problemTitle')}</AccessibleText>
                    {selectedReport.problemType || selectedReport.problemDescription ? (
                      <>
                        <AccessibleText variant="body" weight="bold">
                          {selectedReport.problemType ? t(`history.problemTypes.${selectedReport.problemType}`) : t('history.problemReported')}
                        </AccessibleText>
                        {selectedReport.problemDescription ? (
                          <AccessibleText variant="body" color={theme.colors.textSecondary}>
                            {selectedReport.problemDescription}
                          </AccessibleText>
                        ) : null}
                      </>
                    ) : (
                      <AccessibleText variant="body" color={theme.colors.textSecondary}>{t('history.noProblem')}</AccessibleText>
                    )}
                  </View>

                  {selectedReport.problemPhotoUri ? (
                    <View style={styles.modalSection}>
                      <AccessibleText variant="subtitle" weight="extrabold">{t('history.photoLabel')}</AccessibleText>
                      <Image source={{ uri: selectedReport.problemPhotoUri }} style={styles.reportPhoto} resizeMode="cover" />
                    </View>
                  ) : null}

                  {selectedReport.problemAudioUri ? (
                    <View style={styles.modalSection}>
                      <AccessibleText variant="subtitle" weight="extrabold">{t('history.transcriptionLabel')}</AccessibleText>
                      <AccessibleText variant="body" color={theme.colors.textSecondary}>
                        {selectedReport.problemAudioUri}
                      </AccessibleText>
                    </View>
                  ) : null}
                </>
              ) : null}

              <AccessibleButton label={t('common.close')} variant="secondary" onPress={() => setSelectedReport(null)} />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  selector: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  selectorButton: { flex: 1, minHeight: 54, borderWidth: 1.5, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  performanceCard: { padding: 14, gap: 10, marginBottom: 14 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  performanceRow: { gap: 10 },
  performanceMetric: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  section: { gap: 12, marginBottom: 14 },
  tripCard: { padding: 14, gap: 10 },
  summaryGrid: { gap: 10 },
  summaryItem: { gap: 4 },
  noteRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  faceValue: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  clearButton: { marginBottom: 16 },
  flex: { flex: 1 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,27,51,0.50)', justifyContent: 'center', padding: 16 },
  modalCard: { width: '100%', maxHeight: '88%', borderRadius: 22, borderWidth: 1, overflow: 'hidden' },
  modalContent: { padding: 20, gap: 14 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  closeButton: { marginLeft: 'auto', width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  modalSection: { gap: 7 },
  reportPhoto: { width: '100%', height: 190, borderRadius: 14 },
});
