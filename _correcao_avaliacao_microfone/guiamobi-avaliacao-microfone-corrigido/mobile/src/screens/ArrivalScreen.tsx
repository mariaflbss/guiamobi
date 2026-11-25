import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { playClickSound } from '../services/feedback/clickService';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { CommonActions } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import {
  AlertCircle,
  Check,
  Frown,
  Laugh,
  Meh,
  Smile,
  Star,
} from 'lucide-react-native';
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

type Props = NativeStackScreenProps<AppStackParamList, 'Arrival'>;

type TripProblemType = 'information' | 'alert' | 'line' | 'stop' | 'other';

const FEEDBACK_OPTIONS = [
  { value: 1, label: 'Muito incorretas', icon: Frown },
  { value: 2, label: 'Incorretas', icon: Meh },
  { value: 3, label: 'Corretas', icon: Smile },
  { value: 4, label: 'Muito corretas', icon: Laugh },
] as const;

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
  const [arrivedAt] = useState(() => new Date());

  useStatusBarStyle(theme.dark ? 'light' : 'dark');
  const c = theme.colors;

  const elapsedMinutes = Math.max(
    1,
    Math.round(
      (arrivedAt.getTime() - new Date(trip.startedAt).getTime()) / 60000,
    ),
  );

  useEffect(() => {
    announce(`Chegada. Você chegou a ${placeName}.`, {
      haptic: 'success',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function rate(value: number) {
    setRating(value);
    announce('Avaliação registrada.', { haptic: 'light' });
  }

  function chooseInformationAccuracy(value: number) {
    setInformationAccuracy(value);
  }

  function chooseAlertHelpfulness(value: number) {
    setAlertHelpfulness(value);
  }

  function backHome() {
    navigation.dispatch(
      CommonActions.reset({
        index: 0,
        routes: [{ name: 'MainTabs', params: { screen: 'Home' } }],
      }),
    );
  }

  function selectProblemType(value: TripProblemType) {
    setProblemType(value);
  }

  const durationText = t('arrival.minutes', { count: elapsedMinutes });
  const durationValue =
    durationText === 'arrival.minutes'
      ? elapsedMinutes === 1
        ? '1 minuto'
        : `${elapsedMinutes} minutos`
      : durationText;

  const stopsText =
    trip.stopsCount != null
      ? t('arrival.stopsValue', { count: trip.stopsCount })
      : null;

  const stopsValue =
    stopsText === 'arrival.stopsValue'
      ? trip.stopsCount === 1
        ? '1 parada'
        : `${trip.stopsCount} paradas`
      : stopsText;

  const rows: { label: string; value: string }[] = [
    { label: t('arrival.line'), value: `${trip.lineCode} · ${trip.lineName}` },
    { label: t('arrival.duration'), value: durationValue },
    ...(stopsValue ? [{ label: t('arrival.stops'), value: stopsValue }] : []),
    { label: t('arrival.arrivalTime'), value: formatClock(arrivedAt) },
  ];

  return (
    <ScreenContainer
      scroll
      backgroundColor={c.successBg}
      padding={24}
      contentStyle={styles.content}
    >
      <View
        style={[styles.circle, { backgroundColor: c.successStrong }]}
        accessible={false}
        importantForAccessibility="no-hide-descendants"
      >
        <Icon icon={Check} size={48} color="#FFFFFF" strokeWidth={2.4} />
      </View>

      <AccessibleText
        variant="display"
        color={c.successDark}
        style={styles.center}
        accessibilityRole="header"
      >
        Chegada
      </AccessibleText>

      <AccessibleText
        variant="subtitle"
        weight="bold"
        color={c.success}
        style={styles.center}
      >
        Você chegou a {placeName}.
      </AccessibleText>

      <Card
        style={styles.summary}
        borderColor={c.successStrong}
        accessible
        accessibilityLabel={`Resumo da viagem. ${rows
          .map((r) => `${r.label}: ${r.value}`)
          .join('. ')}`}
      >
        <AccessibleText
          variant="body"
          weight="bold"
          color={c.textSecondary}
          style={styles.center}
        >
          Resumo da viagem
        </AccessibleText>

        {rows.map((row) => (
          <View key={row.label} style={styles.row}>
            <AccessibleText
              variant="body"
              weight="semibold"
              color={c.textSecondary}
            >
              {row.label}
            </AccessibleText>
            <AccessibleText
              variant="body"
              weight="extrabold"
              style={styles.value}
            >
              {row.value}
            </AccessibleText>
          </View>
        ))}
      </Card>

      <Card style={styles.rating}>
        <AccessibleText
          variant="body"
          weight="bold"
          color={c.textSecondary}
          style={styles.center}
          accessibilityRole="header"
        >
          Avalie sua viagem
        </AccessibleText>

        <View
          style={styles.stars}
          accessibilityRole="radiogroup"
          accessibilityLabel="Avaliação da viagem"
        >
          {[1, 2, 3, 4, 5].map((value) => (
            <Pressable
              key={value}
              onPress={() => {
                playClickSound();
                rate(value);
              }}
              accessibilityRole="radio"
              accessibilityLabel={`${value} ${value === 1 ? 'estrela' : 'estrelas'}`}
              accessibilityState={{
                selected: rating === value,
                checked: rating === value,
              }}
              style={styles.star}
            >
              <Icon
                icon={Star}
                size={32}
                color={value <= rating ? c.warningStrong : c.borderStrong}
                fill={value <= rating ? c.warningStrong : 'none'}
              />
            </Pressable>
          ))}
        </View>

        {rating > 0 ? (
          <AccessibleText
            variant="caption"
            weight="bold"
            color={c.success}
            style={styles.center}
            accessibilityLiveRegion="polite"
          >
            Avaliação registrada.
          </AccessibleText>
        ) : null}
      </Card>

      <Card style={styles.feedbackCard}>
        <AccessibleText
          variant="body"
          weight="bold"
          color={c.textSecondary}
          style={styles.center}
          accessibilityRole="header"
        >
          As informações da viagem foram corretas?
        </AccessibleText>

        <View
          style={styles.agreementRow}
          accessibilityRole="radiogroup"
          accessibilityLabel="As informações da viagem foram corretas?"
        >
          {FEEDBACK_OPTIONS.map((item) => {
            const selected = informationAccuracy === item.value;

            return (
              <Pressable
                key={`information-${item.value}`}
                onPress={() => {
                  playClickSound();
                  chooseInformationAccuracy(item.value);
                }}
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
                <Icon
                  icon={item.icon}
                  size={30}
                  color={selected ? c.primary : c.textSecondary}
                  strokeWidth={2.2}
                />
                <AccessibleText
                  variant="caption"
                  weight={selected ? 'extrabold' : 'semibold'}
                  style={styles.center}
                >
                  {item.label}
                </AccessibleText>
              </Pressable>
            );
          })}
        </View>

        <AccessibleText
          variant="body"
          weight="bold"
          color={c.textSecondary}
          style={[styles.center, styles.questionSpacing]}
          accessibilityRole="header"
        >
          Os alertas foram úteis?
        </AccessibleText>

        <View
          style={styles.agreementRow}
          accessibilityRole="radiogroup"
          accessibilityLabel="Os alertas foram úteis?"
        >
          {FEEDBACK_OPTIONS.map((item) => {
            const selected = alertHelpfulness === item.value;

            return (
              <Pressable
                key={`alerts-${item.value}`}
                onPress={() => {
                  playClickSound();
                  chooseAlertHelpfulness(item.value);
                }}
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
                <Icon
                  icon={item.icon}
                  size={30}
                  color={selected ? c.primary : c.textSecondary}
                  strokeWidth={2.2}
                />
                <AccessibleText
                  variant="caption"
                  weight={selected ? 'extrabold' : 'semibold'}
                  style={styles.center}
                >
                  {item.label}
                </AccessibleText>
              </Pressable>
            );
          })}
        </View>

        <AccessibleButton
          label={reportVisible ? 'Fechar relatório' : 'Relatar problema'}
          icon={AlertCircle}
          variant="secondary"
          onPress={() => {
            playClickSound();
            setReportVisible((current) => !current);
          }}
          style={styles.optionalButton}
        />

        {reportVisible ? (
          <View
            style={styles.reportOptions}
            accessibilityRole="radiogroup"
            accessibilityLabel="Tipo de problema"
          >
            {(
              [
                ['information', 'Informação'],
                ['alert', 'Alerta'],
                ['line', 'Linha'],
                ['stop', 'Parada'],
                ['other', 'Outro'],
              ] as const
            ).map(([value, label]) => {
              const selected = problemType === value;

              return (
                <Pressable
                  key={value}
                  onPress={() => {
                    playClickSound();
                    selectProblemType(value);
                  }}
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
                  <AccessibleText
                    variant="caption"
                    weight={selected ? 'extrabold' : 'semibold'}
                  >
                    {label}
                  </AccessibleText>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        <AccessibleButton
          label={observationVisible ? 'Fechar observação' : 'Adicionar observação'}
          variant="secondary"
          onPress={() => {
            playClickSound();
            setObservationVisible((current) => !current);
          }}
          style={styles.optionalButton}
        />

        {observationVisible ? (
          <View style={styles.observationBox}>
            <AccessibleText
              variant="caption"
              weight="bold"
              color={c.textSecondary}
              style={styles.observationHint}
            >
              Você pode escrever ou falar uma observação sobre a viagem.
            </AccessibleText>

            <AccessibleTextInput
              label="Observação"
              placeholder="Digite sua observação"
              value={observation}
              onChangeText={setObservation}
              multiline
              textAlignVertical="top"
              style={styles.observationInput}
            />

            <MicrophoneButton
              onTranscript={setObservation}
              onAudioUri={setAudioUri}
            />

            {audioUri ? (
              <AccessibleText
                variant="caption"
                weight="bold"
                color={c.success}
                accessibilityLiveRegion="polite"
              >
                Áudio anexado.
              </AccessibleText>
            ) : null}
          </View>
        ) : null}
      </Card>

      <AccessibleButton
        label={t('arrival.backHome')}
        variant="success"
        size="lg"
        onPress={backHome}
        style={styles.button}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    alignItems: 'center',
    gap: 12,
  },
  circle: {
    width: 104,
    height: 104,
    borderRadius: 52,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  center: {
    textAlign: 'center',
  },
  summary: {
    alignSelf: 'stretch',
    padding: 16,
    gap: 10,
    borderWidth: 2,
    marginTop: 14,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  value: {
    flexShrink: 1,
    textAlign: 'right',
  },
  rating: {
    alignSelf: 'stretch',
    padding: 16,
    gap: 8,
  },
  feedbackCard: {
    alignSelf: 'stretch',
    padding: 16,
    gap: 10,
  },
  agreementRow: {
    flexDirection: 'row',
    gap: 8,
  },
  agreementOption: {
    flex: 1,
    minHeight: 104,
    borderRadius: 14,
    borderWidth: 1.5,
    paddingHorizontal: 6,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  questionSpacing: {
    marginTop: 8,
  },
  optionalButton: {
    alignSelf: 'stretch',
    marginTop: 4,
  },
  reportOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  problemOption: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: 12,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    paddingVertical: 9,
    justifyContent: 'center',
  },
  observationBox: {
    gap: 8,
    marginTop: 4,
  },
  observationHint: {
    marginBottom: 2,
  },
  observationInput: {
    minHeight: 112,
    paddingTop: 12,
  },
  stars: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  star: {
    width: MIN_TOUCH_TARGET + 4,
    height: MIN_TOUCH_TARGET + 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  button: {
    alignSelf: 'stretch',
    marginTop: 4,
  },
});
