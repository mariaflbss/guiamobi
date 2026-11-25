import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { playClickSound } from '../services/feedback/clickService';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { CommonActions } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { AlertCircle, Check, Star } from 'lucide-react-native';
import { ScreenContainer } from '../components/ScreenContainer';
import { AccessibleText } from '../components/AccessibleText';
import { AccessibleButton } from '../components/AccessibleButton';
import { AccessibleTextInput } from '../components/AccessibleTextInput';
import { MicrophoneButton } from '../components/MicrophoneButton';
import { Card } from '../components/Card';
import { Icon } from '../components/Icon';
import { useAccessibility } from '../contexts/AccessibilityContext';
import { useStatusBarStyle } from '../hooks/useStatusBarStyle';
import { AppStackParamList } from '../navigation/types';
import { formatClock } from '../utils/format';
import { MIN_TOUCH_TARGET } from '../theme/theme';
import { tripFeedbackRepository, TripProblemType } from '../database/repositories/tripFeedbackRepository';

type Props = NativeStackScreenProps<AppStackParamList, 'Arrival'>;

/**
 * Chegada (mockup 09): resumo da viagem com a duração real (do início do
 * acompanhamento até agora) e a avaliação por estrelas. A avaliação fica só
 * neste aparelho durante a tela: o app ainda não envia avaliações a nenhum
 * servidor.
 */
export function ArrivalScreen({ route, navigation }: Props) {
  const { t } = useTranslation();
  const { theme, announce } = useAccessibility();
  const { placeName, trip } = route.params;
  const [rating, setRating] = useState(0);
  const [informationAccuracy, setInformationAccuracy] = useState<number | null>(null);
  const [alertHelpfulness, setAlertHelpfulness] = useState<number | null>(null);
  const [observationVisible, setObservationVisible] = useState(false);
  const [observation, setObservation] = useState('');
  const [audioUri, setAudioUri] = useState<string | null>(null);
  const [reportVisible, setReportVisible] = useState(false);
  const [problemType, setProblemType] = useState<TripProblemType | null>(null);
  const savingRef = useRef(false);
  const [arrivedAt] = useState(() => new Date());
  useStatusBarStyle(theme.dark ? 'light' : 'dark');
  const c = theme.colors;

  const elapsedMinutes = Math.max(1, Math.round((arrivedAt.getTime() - new Date(trip.startedAt).getTime()) / 60000));

  useEffect(() => {
    announce(`${t('arrival.title')} ${t('arrival.welcome', { place: placeName })}`, { haptic: 'success' });
    // uma única vez ao abrir
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function rate(value: number) {
    setRating(value);
    announce(t('arrival.thanks'), { haptic: 'light' });
  }

  function chooseInformationAccuracy(value: number) {
    setInformationAccuracy(value);
    if (value <= 2) setObservationVisible(true);
  }

  function chooseAlertHelpfulness(value: number) {
    setAlertHelpfulness(value);
    if (value <= 2) setObservationVisible(true);
  }

  async function saveFeedback() {
    if (savingRef.current) return;
    const hasFeedback = Boolean(
      rating > 0 ||
      informationAccuracy != null ||
      alertHelpfulness != null ||
      observation.trim() ||
      audioUri ||
      problemType,
    );
    if (!hasFeedback) return;

    savingRef.current = true;
    try {
      await tripFeedbackRepository.save({
        tripKey: `${trip.startedAt}|${trip.lineCode}|${trip.destinationLabel}`,
        lineCode: trip.lineCode,
        destinationLabel: trip.destinationLabel,
        startedAt: trip.startedAt,
        completedAt: arrivedAt.toISOString(),
        rating: rating > 0 ? rating : null,
        informationAccuracy,
        alertHelpfulness,
        comment: observation.trim() || null,
        problemType,
        audioUri,
      });
    } catch {
      // A avaliação é complementar. Se a persistência falhar, voltar para a tela
      // inicial não pode bloquear o encerramento da viagem.
    }
  }

  function backHome() {
    void saveFeedback().finally(() => {
      navigation.dispatch(
        CommonActions.reset({ index: 0, routes: [{ name: 'MainTabs', params: { screen: 'Home' } }] })
      );
    });
  }

  function selectProblemType(value: TripProblemType) {
    setProblemType(value);
    setObservationVisible(true);
  }

  const durationText = t('arrival.minutes', { count: elapsedMinutes });
  const durationValue = durationText === 'arrival.minutes' ? (elapsedMinutes === 1 ? '1 minuto' : `${elapsedMinutes} minutos`) : durationText;
  const stopsText = trip.stopsCount != null ? t('arrival.stopsValue', { count: trip.stopsCount }) : null;
  const stopsValue = stopsText === 'arrival.stopsValue' ? (trip.stopsCount === 1 ? '1 parada' : `${trip.stopsCount} paradas`) : stopsText;
  const rows: { label: string; value: string }[] = [
    { label: t('arrival.line'), value: `${trip.lineCode} · ${trip.lineName}` },
    { label: t('arrival.duration'), value: durationValue },
    ...(stopsValue ? [{ label: t('arrival.stops'), value: stopsValue }] : []),
    { label: t('arrival.arrivalTime'), value: formatClock(arrivedAt) },
  ];

  return (
    <ScreenContainer scroll backgroundColor={c.successBg} padding={24} contentStyle={styles.content}>
      <View style={[styles.circle, { backgroundColor: c.successStrong }]} accessible={false} importantForAccessibility="no-hide-descendants">
        <Icon icon={Check} size={48} color="#FFFFFF" strokeWidth={2.4} />
      </View>

      <AccessibleText variant="display" color={c.successDark} style={styles.center} accessibilityRole="header">
        {t('arrival.title')}
      </AccessibleText>
      <AccessibleText variant="subtitle" weight="bold" color={c.success} style={styles.center}>
        {t('arrival.welcome', { place: placeName })}
      </AccessibleText>

      <Card style={styles.summary} borderColor={c.successStrong} accessible accessibilityLabel={`${t('arrival.summary')}. ${rows.map((r) => `${r.label}: ${r.value}`).join('. ')}`}>
        <AccessibleText variant="body" weight="bold" color={c.textSecondary} style={styles.center}>
          {t('arrival.summary')}
        </AccessibleText>
        {rows.map((row) => (
          <View key={row.label} style={styles.row}>
            <AccessibleText variant="body" weight="semibold" color={c.textSecondary}>
              {row.label}
            </AccessibleText>
            <AccessibleText variant="body" weight="extrabold" style={styles.value}>
              {row.value}
            </AccessibleText>
          </View>
        ))}
      </Card>

      <Card style={styles.rating}>
        <AccessibleText variant="body" weight="bold" color={c.textSecondary} style={styles.center} accessibilityRole="header">
          {t('arrival.rate')}
        </AccessibleText>
        <View style={styles.stars} accessibilityRole="radiogroup" accessibilityLabel={t('arrival.rate')}>
          {[1, 2, 3, 4, 5].map((value) => (
            <Pressable
              key={value}
              onPress={() => { playClickSound(); rate(value); }}
              accessibilityRole="radio"
              accessibilityLabel={t('arrival.starLabel', { count: value })}
              accessibilityState={{ selected: rating === value, checked: rating === value }}
              style={styles.star}
            >
              <Icon icon={Star} size={32} color={value <= rating ? c.warningStrong : c.borderStrong} fill={value <= rating ? c.warningStrong : 'none'} />
            </Pressable>
          ))}
        </View>
        {rating > 0 ? (
          <AccessibleText variant="caption" weight="bold" color={c.success} style={styles.center} accessibilityLiveRegion="polite">
            {t('arrival.thanks')}
          </AccessibleText>
        ) : null}
      </Card>

      <Card style={styles.feedbackCard}>
        <AccessibleText variant="body" weight="bold" color={c.textSecondary} style={styles.center} accessibilityRole="header">
          {t('arrival.informationAccuracy')}
        </AccessibleText>
        <View style={styles.agreementRow} accessibilityRole="radiogroup" accessibilityLabel={t('arrival.informationAccuracy')}>
          {[
            { value: 1, label: t('arrival.agreement.disagreeStrongly'), emoji: '😣' },
            { value: 2, label: t('arrival.agreement.disagree'), emoji: '😕' },
            { value: 3, label: t('arrival.agreement.agree'), emoji: '🙂' },
            { value: 4, label: t('arrival.agreement.agreeStrongly'), emoji: '😄' },
          ].map((item) => {
            const selected = informationAccuracy === item.value;
            return (
              <Pressable
                key={`information-${item.value}`}
                onPress={() => { playClickSound(); chooseInformationAccuracy(item.value); }}
                accessibilityRole="radio"
                accessibilityLabel={item.label}
                accessibilityState={{ selected, checked: selected }}
                style={[
                  styles.agreementOption,
                  {
                    borderColor: selected ? c.primary : c.border,
                    backgroundColor: selected ? c.primarySoft : c.surface,
                  },
                ]}
              >
                <AccessibleText variant="title" style={styles.emoji} importantForAccessibility="no-hide-descendants">
                  {item.emoji}
                </AccessibleText>
                <AccessibleText variant="caption" weight={selected ? 'extrabold' : 'semibold'} style={styles.center}>
                  {item.label}
                </AccessibleText>
              </Pressable>
            );
          })}
        </View>

        <AccessibleText variant="body" weight="bold" color={c.textSecondary} style={[styles.center, styles.questionSpacing]} accessibilityRole="header">
          {t('arrival.alertHelpfulness')}
        </AccessibleText>
        <View style={styles.agreementRow} accessibilityRole="radiogroup" accessibilityLabel={t('arrival.alertHelpfulness')}>
          {[
            { value: 1, label: t('arrival.agreement.disagreeStrongly'), emoji: '😣' },
            { value: 2, label: t('arrival.agreement.disagree'), emoji: '😕' },
            { value: 3, label: t('arrival.agreement.agree'), emoji: '🙂' },
            { value: 4, label: t('arrival.agreement.agreeStrongly'), emoji: '😄' },
          ].map((item) => {
            const selected = alertHelpfulness === item.value;
            return (
              <Pressable
                key={`alerts-${item.value}`}
                onPress={() => { playClickSound(); chooseAlertHelpfulness(item.value); }}
                accessibilityRole="radio"
                accessibilityLabel={item.label}
                accessibilityState={{ selected, checked: selected }}
                style={[
                  styles.agreementOption,
                  {
                    borderColor: selected ? c.primary : c.border,
                    backgroundColor: selected ? c.primarySoft : c.surface,
                  },
                ]}
              >
                <AccessibleText variant="title" style={styles.emoji} importantForAccessibility="no-hide-descendants">
                  {item.emoji}
                </AccessibleText>
                <AccessibleText variant="caption" weight={selected ? 'extrabold' : 'semibold'} style={styles.center}>
                  {item.label}
                </AccessibleText>
              </Pressable>
            );
          })}
        </View>

        <AccessibleButton
          label={reportVisible ? t('arrival.hideReport') : t('arrival.reportProblem')}
          icon={AlertCircle}
          variant="secondary"
          onPress={() => { setReportVisible((current) => !current); setObservationVisible(true); }}
          style={styles.optionalButton}
        />

        {reportVisible ? (
          <View style={styles.reportOptions} accessibilityRole="radiogroup" accessibilityLabel={t('arrival.problemType')}>
            {([
              ['information', t('arrival.problemTypes.information')],
              ['alert', t('arrival.problemTypes.alert')],
              ['line', t('arrival.problemTypes.line')],
              ['stop', t('arrival.problemTypes.stop')],
              ['other', t('arrival.problemTypes.other')],
            ] as const).map(([value, label]) => {
              const selected = problemType === value;
              return (
                <Pressable
                  key={value}
                  onPress={() => { playClickSound(); selectProblemType(value); }}
                  accessibilityRole="radio"
                  accessibilityLabel={label}
                  accessibilityState={{ selected, checked: selected }}
                  style={[
                    styles.problemOption,
                    {
                      borderColor: selected ? c.primary : c.border,
                      backgroundColor: selected ? c.primarySoft : c.surface,
                    },
                  ]}
                >
                  <AccessibleText variant="caption" weight={selected ? 'extrabold' : 'semibold'}>
                    {label}
                  </AccessibleText>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        <AccessibleButton
          label={observationVisible ? t('arrival.hideObservation') : t('arrival.addObservation')}
          variant="link"
          onPress={() => { setObservationVisible((current) => !current); }}
          style={styles.optionalButton}
        />

        {observationVisible ? (
          <View style={styles.observationBox}>
            <AccessibleText variant="caption" weight="bold" color={c.textSecondary} style={styles.observationHint}>
              {(informationAccuracy != null && informationAccuracy <= 2) || (alertHelpfulness != null && alertHelpfulness <= 2)
                ? t('arrival.observationPrompt')
                : t('arrival.observationOptional')}
            </AccessibleText>
            <AccessibleTextInput
              label={t('arrival.observationLabel')}
              placeholder={t('arrival.observationPlaceholder')}
              value={observation}
              onChangeText={setObservation}
              multiline
              textAlignVertical="top"
              style={styles.observationInput}
            />
            <MicrophoneButton
              onTranscript={(text) => setObservation(text)}
              onAudioUri={(uri) => setAudioUri(uri)}
            />
            {audioUri ? (
              <AccessibleText variant="caption" weight="bold" color={c.success} accessibilityLiveRegion="polite">
                {t('arrival.audioAttached')}
              </AccessibleText>
            ) : null}
          </View>
        ) : null}
      </Card>

      <AccessibleButton label={t('arrival.backHome')} variant="success" size="lg" onPress={backHome} style={styles.button} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { alignItems: 'center', gap: 12 },
  circle: { width: 104, height: 104, borderRadius: 52, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  center: { textAlign: 'center' },
  summary: { alignSelf: 'stretch', padding: 16, gap: 10, borderWidth: 2, marginTop: 14 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  value: { flexShrink: 1, textAlign: 'right' },
  rating: { alignSelf: 'stretch', padding: 16, gap: 8 },
  feedbackCard: { alignSelf: 'stretch', padding: 16, gap: 10 },
  agreementRow: { flexDirection: 'row', gap: 8 },
  agreementOption: { flex: 1, minHeight: 96, borderRadius: 14, borderWidth: 1.5, paddingHorizontal: 6, paddingVertical: 8, alignItems: 'center', justifyContent: 'center', gap: 4 },
  emoji: { fontSize: 26 },
  questionSpacing: { marginTop: 6 },
  optionalButton: { alignSelf: 'stretch', marginTop: 4 },
  reportOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  problemOption: { minHeight: MIN_TOUCH_TARGET, borderRadius: 12, borderWidth: 1.5, paddingHorizontal: 10, paddingVertical: 8, justifyContent: 'center' },
  observationBox: { gap: 8, marginTop: 4 },
  observationHint: { marginBottom: 2 },
  observationInput: { minHeight: 112, paddingTop: 12 },
  stars: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  star: { width: MIN_TOUCH_TARGET + 4, height: MIN_TOUCH_TARGET + 4, alignItems: 'center', justifyContent: 'center' },
  button: { alignSelf: 'stretch', marginTop: 4 },
});
