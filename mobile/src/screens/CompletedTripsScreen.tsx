import React from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Image, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Frown, Meh, Smile, MessageSquareText, Flag } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ScreenContainer } from '../components/ScreenContainer';
import { ScreenHeader } from '../components/ScreenHeader';
import { AccessibleText } from '../components/AccessibleText';
import { AccessibleButton } from '../components/AccessibleButton';
import { Card } from '../components/Card';
import { Icon } from '../components/Icon';
import { useAccessibility } from '../contexts/AccessibilityContext';
import { useAuth } from '../hooks/useAuth';
import { useStatusBarStyle } from '../hooks/useStatusBarStyle';
import { tripFeedbackRepository, TripFeedbackRecord } from '../database/repositories/tripFeedbackRepository';
import { AppStackParamList } from '../navigation/types';
import { playClickSound } from '../services/feedback/clickService';

const FACE_ICONS = [Frown, Meh, Smile];
const RATING_LABELS = ['Ruim', 'Regular', 'Boa'];
const FACE_LABELS = ['Não', 'Parcialmente', 'Sim'];

function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
}

function formatMonth(): string {
  return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(new Date());
}

function RatingFace({ value }: { value: number | null }) {
  const { theme } = useAccessibility();
  if (!value) return <AccessibleText variant="caption" color={theme.colors.textSecondary}>Sem avaliação</AccessibleText>;
  const index = Math.max(0, Math.min(2, value - 1));
  const Face = FACE_ICONS[index];
  return (
    <View style={styles.face}>
      <Icon
        icon={Face}
        size={24}
        color={[theme.colors.error, theme.colors.warningStrong, theme.colors.success][index]}
      />
      <AccessibleText
        variant="caption"
        weight="bold"
        color={[theme.colors.error, theme.colors.warningStrong, theme.colors.success][index]}
      >
        {RATING_LABELS[index]}
      </AccessibleText>
    </View>
  );
}

function FaceValue({ value }: { value: number | null }) {
  const { theme } = useAccessibility();
  if (!value) return <AccessibleText variant="caption" color={theme.colors.textSecondary}>Não respondido</AccessibleText>;
  const index = Math.max(0, Math.min(2, value - 1));
  const Face = FACE_ICONS[index];
  return <View style={styles.face}><Icon icon={Face} size={22} color={theme.colors.primary} /><AccessibleText variant="caption" weight="bold">{FACE_LABELS[index]}</AccessibleText></View>;
}

export function CompletedTripsScreen() {
  const { t } = useTranslation();
  const { theme } = useAccessibility();
  const { user } = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const [items, setItems] = React.useState<TripFeedbackRecord[]>([]);
  const [selected, setSelected] = React.useState<TripFeedbackRecord | null>(null);
  const [previewPhotoUri, setPreviewPhotoUri] = React.useState<string | null>(null);
  useStatusBarStyle('light');

  useFocusEffect(
    React.useCallback(() => {
      let active = true;
      if (!user?.id) return () => { active = false; };
      void tripFeedbackRepository.listByUser(user.id, { limit: 10 }).then((value) => {
        if (active) setItems(value);
      }).catch(() => { if (active) setItems([]); });
      return () => { active = false; };
    }, [user?.id]),
  );

  return (
    <ScreenContainer scroll header={<ScreenHeader title={t('history.completedButton')} subtitle={t('history.completedMonthHint', { month: formatMonth() })} onBack={() => navigation.goBack()} />}>
      {items.length === 0 ? (
        <AccessibleText variant="body" color={theme.colors.textSecondary}>{t('history.emptyCompleted')}</AccessibleText>
      ) : items.map((item) => (
        <Card key={item.id} style={styles.card}>
          <AccessibleText variant="subtitle" weight="extrabold">{item.originLabel} → {item.placeName}</AccessibleText>
          <AccessibleText variant="caption" color={theme.colors.textSecondary}>{item.lineCode} · {item.lineName}</AccessibleText>
          <View style={styles.summaryGrid}>
            <View><AccessibleText variant="caption" color={theme.colors.textSecondary}>{t('history.ratingLabel')}</AccessibleText><RatingFace value={item.rating} /></View>
            <View><AccessibleText variant="caption" color={theme.colors.textSecondary}>{t('history.durationLabel')}</AccessibleText><AccessibleText variant="body" weight="bold">{item.durationMinutes != null ? `${item.durationMinutes} min` : '—'}</AccessibleText></View>
            <View><AccessibleText variant="caption" color={theme.colors.textSecondary}>{t('history.stopsLabel')}</AccessibleText><AccessibleText variant="body" weight="bold">{item.stopsCount != null ? String(item.stopsCount) : '—'}</AccessibleText></View>
          </View>
          <View style={styles.noteRow}>
            <Icon icon={MessageSquareText} size={18} color={theme.colors.primary} />
            <View style={styles.flex}><AccessibleText variant="caption" color={theme.colors.textSecondary}>{t('history.observationLabel')}</AccessibleText><AccessibleText variant="body" weight="semibold">{item.note?.trim() || t('history.noObservation')}</AccessibleText></View>
          </View>
          <AccessibleButton label={t('history.viewReport')} icon={Flag} variant="secondary" onPress={() => { playClickSound(); setSelected(item); }} />
          <AccessibleText variant="caption" color={theme.colors.textSecondary}>{formatDateTime(item.arrivedAt)}</AccessibleText>
        </Card>
      ))}

      <Modal visible={Boolean(selected)} transparent animationType="fade" onRequestClose={() => setSelected(null)} accessibilityViewIsModal>
        <View style={styles.backdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
            <ScrollView contentContainerStyle={styles.modalContent} showsVerticalScrollIndicator>
              <View style={styles.modalHeader}>
                <AccessibleText variant="heading" weight="extrabold">{t('history.reportTitle')}</AccessibleText>
                <Pressable onPress={() => { playClickSound(); setSelected(null); }} accessibilityRole="button" accessibilityLabel={t('common.close')} style={styles.close}><AccessibleText variant="button" weight="bold" color={theme.colors.primary}>×</AccessibleText></Pressable>
              </View>
              {selected ? (
                <>
                  <AccessibleText variant="body" weight="extrabold">{selected.originLabel} → {selected.placeName}</AccessibleText>
                  <AccessibleText variant="caption" color={theme.colors.textSecondary}>{selected.lineCode} · {selected.lineName} · {formatDateTime(selected.arrivedAt)}</AccessibleText>
                  <View style={styles.modalSection}><AccessibleText variant="subtitle" weight="extrabold">{t('history.generalRating')}</AccessibleText><RatingFace value={selected.rating} /></View>
                  <View style={styles.modalSection}><AccessibleText variant="subtitle" weight="extrabold">{t('history.informationRating')}</AccessibleText><FaceValue value={selected.informationAccuracy} /></View>
                  <View style={styles.modalSection}><AccessibleText variant="subtitle" weight="extrabold">{t('history.alertRating')}</AccessibleText><FaceValue value={selected.alertHelpfulness} /></View>
                  <View style={styles.modalSection}><AccessibleText variant="subtitle" weight="extrabold">{t('history.observationLabel')}</AccessibleText><AccessibleText variant="body" color={theme.colors.textSecondary}>{selected.note?.trim() || t('history.noObservation')}</AccessibleText></View>
                  <View style={styles.modalSection}>
                    <AccessibleText variant="subtitle" weight="extrabold">{t('history.problemTitle')}</AccessibleText>
                    {selected.problemType || selected.problemDescription || selected.problemAudioUri ? <>
                      <AccessibleText variant="body" weight="bold">
                        {selected.problemType
                          ? ({
                              line: 'Linha',
                              stop: 'Parada',
                              information: 'Informação',
                              alert: 'Alerta',
                              other: 'Outro',
                            } as Record<string, string>)[selected.problemType] || t('history.problemReported')
                          : t('history.problemReported')}
                      </AccessibleText>
                      {(selected.problemDescription?.trim() || selected.problemAudioUri?.trim()) ? (
                        <AccessibleText variant="body" color={theme.colors.textSecondary}>
                          {selected.problemDescription?.trim() || selected.problemAudioUri?.trim()}
                        </AccessibleText>
                      ) : null}
                    </> : <AccessibleText variant="body" color={theme.colors.textSecondary}>{t('history.noProblem')}</AccessibleText>}
                  </View>
                  {selected.problemPhotoUri ? (
                    <View style={styles.modalSection}>
                      <AccessibleText variant="subtitle" weight="extrabold">{t('history.photoLabel')}</AccessibleText>
                      <Pressable
                        onPress={() => {
                          playClickSound();
                          setPreviewPhotoUri(selected.problemPhotoUri);
                        }}
                        accessibilityRole="button"
                        accessibilityLabel="Visualizar foto anexada"
                      >
                        <Image source={{ uri: selected.problemPhotoUri }} style={styles.photo} resizeMode="cover" />
                        <AccessibleText variant="caption" weight="bold" color={theme.colors.primary} style={styles.photoHint}>
                          Tocar para visualizar a foto inteira
                        </AccessibleText>
                      </Pressable>
                    </View>
                  ) : null}
                </>
              ) : null}
              <AccessibleButton label={t('common.close')} variant="secondary" onPress={() => setSelected(null)} />
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        visible={Boolean(previewPhotoUri)}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewPhotoUri(null)}
        accessibilityViewIsModal
      >
        <View style={styles.photoPreviewBackdrop}>
          <View
            style={[
              styles.photoPreviewCard,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <View style={styles.modalHeader}>
              <AccessibleText variant="subtitle" weight="extrabold">
                Foto anexada
              </AccessibleText>
              <Pressable
                onPress={() => {
                  playClickSound();
                  setPreviewPhotoUri(null);
                }}
                accessibilityRole="button"
                accessibilityLabel={t('common.close')}
                style={styles.close}
              >
                <AccessibleText
                  variant="button"
                  weight="bold"
                  color={theme.colors.primary}
                >
                  ×
                </AccessibleText>
              </Pressable>
            </View>
            {previewPhotoUri ? (
              <Image
                source={{ uri: previewPhotoUri }}
                style={styles.fullPhoto}
                resizeMode="contain"
              />
            ) : null}
          </View>
        </View>
      </Modal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  card: { padding: 14, gap: 10, marginBottom: 12 },
  summaryGrid: { gap: 10 },
  noteRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  face: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,27,51,0.50)', justifyContent: 'center', padding: 16 },
  modalCard: { width: '100%', maxHeight: '88%', borderRadius: 22, borderWidth: 1, overflow: 'hidden' },
  modalContent: { padding: 20, gap: 14 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  close: { marginLeft: 'auto', width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  modalSection: { gap: 7 },
  photo: { width: '100%', height: 190, borderRadius: 14 },
  photoHint: { marginTop: 4 },
  photoPreviewBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'center', padding: 16 },
  photoPreviewCard: { width: '100%', height: '88%', borderRadius: 22, borderWidth: 1, overflow: 'hidden', padding: 14, gap: 10 },
  fullPhoto: { flex: 1, width: '100%' },
});
