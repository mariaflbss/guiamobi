import React, { useEffect, useRef, useState } from 'react';
import { Alert, Image, Modal, Pressable, StyleSheet, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { CommonActions } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import type { LucideIcon } from 'lucide-react-native';
import {
  AlertCircle,
  Camera,
  Check,
  Frown,
  Flag,
  MapPin,
  Meh,
  MessageSquareText,
  Save,
  Share2,
  Smile,
} from 'lucide-react-native';
import { ScreenContainer } from '../components/ScreenContainer';
import { AccessibleText } from '../components/AccessibleText';
import { AccessibleButton } from '../components/AccessibleButton';
import { AccessibleTextInput } from '../components/AccessibleTextInput';
import { MicrophoneButton } from '../components/MicrophoneButton';
import { Card } from '../components/Card';
import { Icon } from '../components/Icon';
import { useAccessibility } from '../contexts/AccessibilityContext';
import { useAuth } from '../hooks/useAuth';
import { useStatusBarStyle } from '../hooks/useStatusBarStyle';
import { AppStackParamList } from '../navigation/types';
import { formatClock } from '../utils/format';
import { MIN_TOUCH_TARGET } from '../theme/theme';
import { playClickSound } from '../services/feedback/clickService';
import { tripFeedbackRepository } from '../database/repositories/tripFeedbackRepository';
import { tripPerformanceRepository } from '../database/repositories/tripPerformanceRepository';
import { buildTripSummaryShareMessage, shareText } from '../services/share/shareTripService';

type Props = NativeStackScreenProps<AppStackParamList, 'Arrival'>;
type TripProblemType = 'line' | 'stop' | 'information' | 'alert' | 'other';
type FaceOption = { value: number; icon: LucideIcon };

const FACE_OPTIONS: FaceOption[] = [
  { value: 1, icon: Frown },
  { value: 2, icon: Meh },
  { value: 3, icon: Smile },
];

const FACE_LABELS = ['Não', 'Parcialmente', 'Sim'];
const RATING_FACE_LABELS = ['Ruim', 'Regular', 'Boa'];

export function ArrivalScreen({ route, navigation }: Props) {
  const { t } = useTranslation();
  const { theme, announce } = useAccessibility();
  const { user } = useAuth();
  const { placeName, trip } = route.params;
  const [rating, setRating] = useState(0);
  const [informationAccuracy, setInformationAccuracy] = useState<number | null>(null);
  const [alertHelpfulness, setAlertHelpfulness] = useState<number | null>(null);
  const [observation, setObservation] = useState('');
  const [observationVisible, setObservationVisible] = useState(false);
  const [reportVisible, setReportVisible] = useState(false);
  const [problemType, setProblemType] = useState<TripProblemType | null>(null);
  const [problemDescription, setProblemDescription] = useState('');
  const [reportPhotoUri, setReportPhotoUri] = useState<string | null>(null);
  const [previewPhotoVisible, setPreviewPhotoVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [arrivedAt] = useState(() => new Date());
  const performanceRecordedRef = useRef(false);

  useStatusBarStyle(theme.dark ? 'light' : 'dark');
  const c = theme.colors;

  const elapsedMinutes = Math.max(
    1,
    Math.round((arrivedAt.getTime() - new Date(trip.startedAt).getTime()) / 60000),
  );

  useEffect(() => {
    announce(`Chegada. Você chegou a ${placeName}.`, { haptic: 'success' });

    if (!performanceRecordedRef.current) {
      performanceRecordedRef.current = true;
      void tripPerformanceRepository.record({
        durationMinutes: Math.max(1, Math.round((arrivedAt.getTime() - new Date(trip.startedAt).getTime()) / 60000)),
        stopsCount: trip.stopsCount ?? null,
        startedAt: trip.startedAt,
        arrivedAt: arrivedAt.toISOString(),
      }).catch(() => {
        // O relatório é complementar e não deve impedir a avaliação da viagem.
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const durationText = t('arrival.minutes', { count: elapsedMinutes });
  const durationValue = durationText === 'arrival.minutes'
    ? elapsedMinutes === 1 ? '1 minuto' : `${elapsedMinutes} minutos`
    : durationText;

  const stopsText = trip.stopsCount != null ? t('arrival.stopsValue', { count: trip.stopsCount }) : null;
  const stopsValue = stopsText === 'arrival.stopsValue'
    ? trip.stopsCount === 1 ? '1 parada' : `${trip.stopsCount} paradas`
    : stopsText;

  const rows: { label: string; value: string }[] = [
    { label: t('arrival.line'), value: `${trip.lineCode} · ${trip.lineName}` },
    { label: t('arrival.duration'), value: durationValue },
    ...(stopsValue ? [{ label: t('arrival.stops'), value: stopsValue }] : []),
    { label: t('arrival.arrivalTime'), value: formatClock(arrivedAt) },
  ];

  async function shareTripSummary() {
    playClickSound();
    const message = buildTripSummaryShareMessage(
      placeName,
      trip,
      durationValue,
      stopsValue,
      formatClock(arrivedAt),
    );

    const shared = await shareText(message, 'Compartilhar resumo da viagem');
    if (shared) {
      announce('Resumo da viagem compartilhado.', { haptic: 'light' });
    }
  }

  async function attachPhoto() {
    Alert.alert(
      'Adicionar uma foto',
      'Escolha de onde deseja pegar a foto deste relato.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Tirar foto',
          onPress: () => {
            void (async () => {
              try {
                const permission =
                  await ImagePicker.requestCameraPermissionsAsync();

                if (!permission.granted) {
                  Alert.alert(
                    'Permissão necessária',
                    'Permita o acesso à câmera para anexar uma foto.',
                  );
                  return;
                }

                const result = await ImagePicker.launchCameraAsync({
                  mediaTypes: ['images'],
                  allowsEditing: true,
                  quality: 0.8,
                });

                if (!result.canceled && result.assets?.[0]?.uri) {
                  setReportPhotoUri(result.assets[0].uri);
                  announce('Foto anexada.', { haptic: 'success' });
                }
              } catch {
                Alert.alert(
                  'Relatar problema',
                  'Não foi possível anexar a foto. Tente novamente.',
                );
              }
            })();
          },
        },
        {
          text: 'Escolher da galeria',
          onPress: () => {
            void (async () => {
              try {
                const permission =
                  await ImagePicker.requestMediaLibraryPermissionsAsync();

                if (!permission.granted) {
                  Alert.alert(
                    'Permissão necessária',
                    'Permita o acesso às fotos para anexar uma imagem.',
                  );
                  return;
                }

                const result =
                  await ImagePicker.launchImageLibraryAsync({
                    mediaTypes: ['images'],
                    allowsEditing: true,
                    quality: 0.8,
                    selectionLimit: 1,
                  });

                if (!result.canceled && result.assets?.[0]?.uri) {
                  setReportPhotoUri(result.assets[0].uri);
                  announce('Foto anexada.', { haptic: 'success' });
                }
              } catch {
                Alert.alert(
                  'Relatar problema',
                  'Não foi possível anexar a foto. Tente novamente.',
                );
              }
            })();
          },
        },
      ],
    );
  }

  async function saveFeedback() {
    if (!user?.id || saving) return;
    setSaving(true);

    try {
      await tripFeedbackRepository.save({
        userId: user.id,
        originLabel: trip.originLabel,
        placeName,
        lineCode: trip.lineCode,
        lineName: trip.lineName,
        durationMinutes: elapsedMinutes,
        stopsCount: trip.stopsCount,
        startedAt: trip.startedAt,
        arrivedAt: arrivedAt.toISOString(),
        rating: rating || null,
        informationAccuracy,
        alertHelpfulness,
        note: observation.trim() || null,
        problemType,
        problemDescription: problemDescription.trim() || null,
        problemPhotoUri: reportPhotoUri,
        problemAudioUri: null,
      });

      setSaved(true);
      announce('Avaliação salva. Você poderá consultar a observação depois no Histórico.', { haptic: 'success' });
    } catch {
      Alert.alert('Não foi possível salvar', 'Tente salvar novamente.');
    } finally {
      setSaving(false);
    }
  }

  function backHome() {
    navigation.dispatch(
      CommonActions.reset({
        index: 0,
        routes: [{ name: 'MainTabs', params: { screen: 'Home' } }],
      }),
    );
  }

  return (
    <ScreenContainer scroll backgroundColor={c.successBg} padding={20} contentStyle={styles.content}>
      <View
        style={[styles.circle, { backgroundColor: c.successStrong }]}
        accessible={false}
        importantForAccessibility="no-hide-descendants"
      >
        <Icon icon={Check} size={44} color="#FFFFFF" strokeWidth={2.5} />
      </View>

      <AccessibleText variant="display" color={c.successDark} style={styles.center} accessibilityRole="header">
        {t('arrival.title')}
      </AccessibleText>
      <AccessibleText variant="subtitle" weight="bold" color={c.success} style={styles.center}>
        {t('arrival.welcome', { place: placeName })}
      </AccessibleText>

      <Card style={styles.card} borderColor={c.successStrong}>
        <View style={styles.sectionHeading}>
          <Icon icon={MapPin} size={22} color={c.success} />
          <AccessibleText variant="subtitle" weight="extrabold">{t('arrival.summary')}</AccessibleText>
        </View>
        {rows.map((row) => (
          <View key={row.label} style={styles.row}>
            <AccessibleText variant="body" weight="semibold" color={c.textSecondary}>{row.label}</AccessibleText>
            <AccessibleText variant="body" weight="extrabold" style={styles.value}>{row.value}</AccessibleText>
          </View>
        ))}
      </Card>

      <AccessibleButton
        label="Compartilhar resumo da viagem"
        icon={Share2}
        variant="secondary"
        onPress={() => void shareTripSummary()}
        style={styles.shareButton}
        accessibilityHint="Abre o compartilhamento do Android com os dados do resumo desta viagem."
      />

      <Card style={styles.card}>
        <View style={styles.sectionHeading}>
          <Icon icon={Smile} size={22} color={c.primary} />
          <AccessibleText variant="subtitle" weight="extrabold">Avalie sua viagem</AccessibleText>
        </View>
        <View style={styles.faceRow} accessibilityRole="radiogroup" accessibilityLabel="Avaliação geral da viagem">
          {FACE_OPTIONS.map((option, index) => {
            const selected = rating === option.value;
            const label = RATING_FACE_LABELS[index];
            return (
              <Pressable
                key={option.value}
                onPress={() => { playClickSound(); setRating(option.value); }}
                accessibilityRole="radio"
                accessibilityLabel={label}
                accessibilityState={{ selected, checked: selected }}
                style={[
                  styles.faceOption,
                  {
                    borderColor: selected
                      ? [c.error, c.warningStrong, c.success][index]
                      : c.border,
                    backgroundColor: selected ? c.surfaceAlt : c.surface,
                  },
                ]}
              >
                <Icon
                  icon={option.icon}
                  size={34}
                  color={[c.error, c.warningStrong, c.success][index]}
                />
                <AccessibleText variant="caption" weight={selected ? 'extrabold' : 'semibold'} style={styles.center}>{label}</AccessibleText>
              </Pressable>
            );
          })}
        </View>
      </Card>

      <FeedbackCard title="As informações da viagem foram corretas?" selected={informationAccuracy} onSelect={setInformationAccuracy} />
      <FeedbackCard title="Os alertas foram úteis?" selected={alertHelpfulness} onSelect={setAlertHelpfulness} />

      <Card style={styles.card}>
        <View style={styles.sectionHeading}>
          <Icon icon={MessageSquareText} size={22} color={c.primary} />
          <AccessibleText variant="subtitle" weight="extrabold">Adicionar observação</AccessibleText>
        </View>
        <AccessibleText variant="caption" color={c.textSecondary}>
          Anote algo sobre a parada {placeName} para consultar depois.
        </AccessibleText>

        {!observationVisible ? (
          <AccessibleButton
            label="Adicionar anotação"
            icon={MessageSquareText}
            variant="secondary"
            onPress={() => setObservationVisible(true)}
          />
        ) : (
          <View style={styles.expandedBlock}>
            <AccessibleTextInput
              label="Observação"
              placeholder="Escreva uma anotação sobre esta parada"
              value={observation}
              onChangeText={setObservation}
              multiline
              textAlignVertical="top"
              style={styles.observationInput}
            />
            <AccessibleButton label="Fechar anotação" variant="link" onPress={() => setObservationVisible(false)} />
          </View>
        )}
      </Card>

      <Card style={styles.card}>
        <View style={styles.sectionHeading}>
          <Icon icon={Flag} size={22} color={c.error} />
          <AccessibleText variant="subtitle" weight="extrabold">Relatar problema</AccessibleText>
        </View>
        <AccessibleText variant="caption" color={c.textSecondary}>
          Registre um problema da linha {trip.lineCode} ou da parada {placeName}.
        </AccessibleText>

        {!reportVisible ? (
          <AccessibleButton
            label="Relatar um problema"
            icon={AlertCircle}
            variant="secondary"
            onPress={() => setReportVisible(true)}
          />
        ) : (
          <View style={styles.expandedBlock}>
            <AccessibleText variant="body" weight="bold">Onde ocorreu o problema?</AccessibleText>
            <View style={styles.problemOptions} accessibilityRole="radiogroup" accessibilityLabel="Onde ocorreu o problema?">
              {([
                ['line', 'Linha'],
                ['stop', 'Parada'],
                ['information', 'Informação'],
                ['alert', 'Alerta'],
                ['other', 'Outro'],
              ] as const).map(([value, label]) => {
                const selected = problemType === value;
                return (
                  <Pressable
                    key={value}
                    onPress={() => {
                      playClickSound();
                      setProblemType(selected ? null : value);
                    }}
                    accessibilityRole="radio"
                    accessibilityLabel={label}
                    accessibilityState={{ selected, checked: selected }}
                    style={[styles.problemOption, { borderColor: selected ? c.primary : c.border, backgroundColor: selected ? c.primarySoft : c.surface }]}
                  >
                    <AccessibleText variant="caption" weight={selected ? 'extrabold' : 'semibold'}>{label}</AccessibleText>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.descriptionRow}>
              <View style={styles.descriptionField}>
                <AccessibleTextInput
                  label="Descrição do problema"
                  placeholder="Explique o que aconteceu"
                  value={problemDescription}
                  onChangeText={setProblemDescription}
                  multiline
                  textAlignVertical="top"
                  style={styles.observationInput}
                />
              </View>
              <MicrophoneButton
                compact
                continuous={false}
                autoStopOnFinal
                onTranscript={setProblemDescription}
                onFinalTranscript={setProblemDescription}
              />
            </View>

            <AccessibleButton
              label={reportPhotoUri ? 'Substituir foto' : 'Adicionar uma foto'}
              icon={Camera}
              variant="secondary"
              onPress={() => void attachPhoto()}
            />

            {reportPhotoUri ? (
              <View style={styles.photoPreviewBlock}>
                <AccessibleText variant="caption" weight="bold" color={c.success}>
                  Foto anexada
                </AccessibleText>
                <Pressable
                  onPress={() => {
                    playClickSound();
                    setPreviewPhotoVisible(true);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Visualizar imagem anexada"
                  style={[
                    styles.photoPreviewButton,
                    { borderColor: c.border, backgroundColor: c.surface },
                  ]}
                >
                  <Image
                    source={{ uri: reportPhotoUri }}
                    style={styles.photoThumbnail}
                    resizeMode="cover"
                  />
                  <AccessibleText
                    variant="caption"
                    weight="bold"
                    color={c.primary}
                  >
                    Visualizar imagem anexada
                  </AccessibleText>
                </Pressable>
              </View>
            ) : null}

            <AccessibleButton label="Fechar relato" variant="link" onPress={() => setReportVisible(false)} />
          </View>
        )}
      </Card>

      <Modal
        visible={previewPhotoVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewPhotoVisible(false)}
        accessibilityViewIsModal
      >
        <View style={styles.photoModalBackdrop}>
          <View
            style={[
              styles.photoModalCard,
              { backgroundColor: c.surface, borderColor: c.border },
            ]}
          >
            <View style={styles.photoModalHeader}>
              <AccessibleText variant="subtitle" weight="extrabold">
                Imagem anexada
              </AccessibleText>
              <Pressable
                onPress={() => {
                  playClickSound();
                  setPreviewPhotoVisible(false);
                }}
                accessibilityRole="button"
                accessibilityLabel="Fechar imagem"
                style={styles.photoModalClose}
              >
                <AccessibleText
                  variant="button"
                  weight="bold"
                  color={c.primary}
                >
                  ×
                </AccessibleText>
              </Pressable>
            </View>
            {reportPhotoUri ? (
              <Image
                source={{ uri: reportPhotoUri }}
                style={styles.fullPhoto}
                resizeMode="contain"
              />
            ) : null}
          </View>
        </View>
      </Modal>

      <AccessibleButton
        label={saved ? 'Avaliação salva' : t('common.save')}
        icon={saved ? Check : Save}
        variant="success"
        size="lg"
        loading={saving}
        onPress={() => void saveFeedback()}
        style={styles.button}
      />

      <AccessibleButton label={t('arrival.backHome')} variant="secondary" size="lg" onPress={backHome} style={styles.button} />
    </ScreenContainer>
  );
}

function FeedbackCard({
  title,
  selected,
  onSelect,
}: {
  title: string;
  selected: number | null;
  onSelect: (value: number) => void;
}) {
  const { theme } = useAccessibility();
  const c = theme.colors;

  return (
    <Card style={styles.card}>
      <AccessibleText variant="subtitle" weight="extrabold" style={styles.center}>{title}</AccessibleText>
      <View style={styles.faceRow} accessibilityRole="radiogroup" accessibilityLabel={title}>
        {FACE_OPTIONS.map((option, index) => {
          const isSelected = selected === option.value;
          return (
            <Pressable
              key={option.value}
              onPress={() => { playClickSound(); onSelect(option.value); }}
              accessibilityRole="radio"
              accessibilityLabel={FACE_LABELS[index]}
              accessibilityState={{ selected: isSelected, checked: isSelected }}
              style={[styles.faceOption, { borderColor: isSelected ? c.primary : c.border, backgroundColor: isSelected ? c.primarySoft : c.surface }]}
            >
              <Icon icon={option.icon} size={34} color={isSelected ? c.primary : c.textSecondary} />
              <AccessibleText variant="caption" weight={isSelected ? 'extrabold' : 'semibold'} style={styles.center}>{FACE_LABELS[index]}</AccessibleText>
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  content: { alignItems: 'center', gap: 12 },
  circle: { width: 92, height: 92, borderRadius: 46, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  center: { textAlign: 'center' },
  card: { alignSelf: 'stretch', padding: 16, gap: 12, borderWidth: 1 },
  shareButton: { alignSelf: 'stretch' },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  value: { flexShrink: 1, textAlign: 'right' },
  faceRow: { flexDirection: 'row', gap: 8 },
  faceOption: { flex: 1, minHeight: 112, borderRadius: 14, borderWidth: 1.5, paddingHorizontal: 6, paddingVertical: 10, alignItems: 'center', justifyContent: 'center', gap: 8 },
  expandedBlock: { gap: 10 },
  observationInput: { minHeight: 112, paddingTop: 12 },
  descriptionRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  descriptionField: { flex: 1 },
  problemOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  photoPreviewBlock: { gap: 7 },
  photoPreviewButton: { borderWidth: 1, borderRadius: 14, padding: 8, gap: 8 },
  photoThumbnail: { width: '100%', height: 150, borderRadius: 10 },
  photoModalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'center', padding: 16 },
  photoModalCard: { width: '100%', height: '82%', borderRadius: 22, borderWidth: 1, overflow: 'hidden', padding: 14, gap: 10 },
  photoModalHeader: { flexDirection: 'row', alignItems: 'center' },
  photoModalClose: { marginLeft: 'auto', width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  fullPhoto: { flex: 1, width: '100%' },
  problemOption: { minHeight: MIN_TOUCH_TARGET, borderRadius: 12, borderWidth: 1.5, paddingHorizontal: 14, paddingVertical: 9, justifyContent: 'center' },
  button: { alignSelf: 'stretch', marginTop: 2 },
});
