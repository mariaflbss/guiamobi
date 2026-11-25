import React from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { CalendarDays, Clock3, MapPin, Search, LocateFixed, Trash2 } from 'lucide-react-native';
import { ScreenContainer } from '../components/ScreenContainer';
import { ScreenHeader } from '../components/ScreenHeader';
import { AccessibleText } from '../components/AccessibleText';
import { AccessibleButton } from '../components/AccessibleButton';
import { AccessibleTextInput } from '../components/AccessibleTextInput';
import { Card } from '../components/Card';
import { Icon } from '../components/Icon';
import { InlineMessage } from '../components/InlineMessage';
import { useAccessibility } from '../contexts/AccessibilityContext';
import { useLocationSearch } from '../hooks/useLocationSearch';
import { AppStackParamList } from '../navigation/types';
import { scheduleService, ScheduledTrip } from '../services/schedule/scheduleService';
import { playClickSound } from '../services/feedback/clickService';

type Navigation = NativeStackNavigationProp<AppStackParamList>;

function formatDateInput(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

function formatTimeInput(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}:${digits.slice(2)}`;
}

function parseDateTime(dateText: string, timeText: string): Date | null {
  const dateMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(dateText.trim());
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(timeText.trim());
  if (!dateMatch || !timeMatch) return null;

  const day = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const year = Number(dateMatch[3]);
  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);

  if (month < 1 || month > 12 || hour > 23 || minute > 59) return null;

  const result = new Date(year, month - 1, day, hour, minute, 0, 0);
  if (
    result.getFullYear() !== year ||
    result.getMonth() !== month - 1 ||
    result.getDate() !== day ||
    result.getHours() !== hour ||
    result.getMinutes() !== minute
  ) {
    return null;
  }

  return result;
}

function formatSavedDate(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'full',
    timeStyle: 'short',
  }).format(new Date(iso));
}

export function ScheduleTripScreen() {
  const { t } = useTranslation();
  const { theme, announce } = useAccessibility();
  const navigation = useNavigation<Navigation>();
  const c = theme.colors;

  const [destination, setDestination] = React.useState('');
  const [dateText, setDateText] = React.useState('');
  const [timeText, setTimeText] = React.useState('');
  const [meetingQuery, setMeetingQuery] = React.useState('');
  const [meetingPointLabel, setMeetingPointLabel] = React.useState('');
  const [meetingPointCoords, setMeetingPointCoords] = React.useState<{ latitude: number; longitude: number } | null>(null);
  const [savedTrip, setSavedTrip] = React.useState<ScheduledTrip | null>(null);
  const [error, setError] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  const {
    isLocating,
    isSearching,
    suggestions,
    searchError,
    getCurrentLocation,
    searchAddress,
    clearSuggestions,
  } = useLocationSearch();

  const loadSchedule = React.useCallback(async () => {
    const existing = await scheduleService.get().catch(() => null);
    setSavedTrip(existing);
  }, []);

  useFocusEffect(
    React.useCallback(() => {
      void loadSchedule();
    }, [loadSchedule]),
  );

  function selectMeetingPoint(item: { label: string; secondaryLabel?: string; coordinates: { latitude: number; longitude: number } }) {
    playClickSound();
    const label = item.secondaryLabel ? `${item.label}, ${item.secondaryLabel}` : item.label;
    setMeetingPointLabel(label);
    setMeetingPointCoords(item.coordinates);
    setMeetingQuery(label);
    clearSuggestions();
  }

  async function useCurrentLocation() {
    setError('');
    const current = await getCurrentLocation();
    if (!current) {
      setError(t('schedule.locationDenied'));
      return;
    }

    setMeetingPointLabel(current.label);
    setMeetingQuery(current.label);
    setMeetingPointCoords({ latitude: current.latitude, longitude: current.longitude });
    clearSuggestions();
  }

  async function save() {
    setError('');

    const startsAt = parseDateTime(dateText, timeText);
    if (!destination.trim()) {
      setError(t('schedule.destinationRequired'));
      return;
    }
    if (!startsAt) {
      setError(t('schedule.dateTimeInvalid'));
      return;
    }
    if (startsAt.getTime() <= Date.now()) {
      setError(t('schedule.dateTimePast'));
      return;
    }
    if (!meetingPointLabel.trim() || !meetingPointCoords) {
      setError(t('schedule.meetingPointRequired'));
      return;
    }

    setSaving(true);
    try {
      const result = await scheduleService.create({
        destination: destination.trim(),
        startsAt: startsAt.toISOString(),
        meetingPointLabel: meetingPointLabel.trim(),
        latitude: meetingPointCoords.latitude,
        longitude: meetingPointCoords.longitude,
      });

      setSavedTrip(result);
      announce(t('schedule.savedAnnounce'), { haptic: 'success' });
      Alert.alert(t('schedule.savedTitle'), t('schedule.savedMessage'));
    } catch (err) {
      const message = err instanceof Error ? err.message : t('schedule.saveError');
      setError(message);
    } finally {
      setSaving(false);
    }
  }

  async function cancelSchedule() {
    setError('');
    try {
      await scheduleService.cancel();
      setSavedTrip(null);
      announce(t('schedule.cancelledAnnounce'), { haptic: 'success' });
    } catch {
      setError(t('schedule.cancelError'));
    }
  }

  return (
    <ScreenContainer
      scroll
      header={
        <ScreenHeader
          title={t('schedule.title')}
          subtitle={t('schedule.subtitle')}
          onBack={() => navigation.goBack()}
        />
      }
    >
      {savedTrip ? (
        <Card style={styles.savedCard}>
          <View style={[styles.savedIcon, { backgroundColor: c.primarySoft }]}>
            <Icon icon={CalendarDays} size={24} color={c.primary} />
          </View>
          <View style={styles.savedTexts}>
            <AccessibleText variant="subtitle" weight="extrabold">
              {t('schedule.existingTitle')}
            </AccessibleText>
            <AccessibleText variant="body" weight="bold">
              {savedTrip.destination}
            </AccessibleText>
            <AccessibleText variant="caption" color={c.textSecondary}>
              {formatSavedDate(savedTrip.startsAt)}
            </AccessibleText>
            <AccessibleText variant="caption" color={c.textSecondary}>
              {t('schedule.existingMeetingPoint', { point: savedTrip.meetingPointLabel })}
            </AccessibleText>
          </View>
          <Pressable
            onPress={() => {
              playClickSound();
              void cancelSchedule();
            }}
            accessibilityRole="button"
            accessibilityLabel={t('schedule.cancel')}
            style={[styles.deleteButton, { borderColor: c.border }]}
          >
            <Icon icon={Trash2} size={20} color={c.error} />
          </Pressable>
        </Card>
      ) : null}

      <Card style={styles.formCard}>
        <AccessibleText variant="subtitle" weight="extrabold">
          {t('schedule.formTitle')}
        </AccessibleText>

        <AccessibleText variant="caption" color={c.textSecondary} style={styles.formHint}>
          {t('schedule.formHint')}
        </AccessibleText>

        <AccessibleTextInput
          label={t('schedule.destination')}
          placeholder={t('schedule.destinationPlaceholder')}
          icon={MapPin}
          value={destination}
          onChangeText={setDestination}
          autoCapitalize="sentences"
        />

        <View style={styles.row}>
          <View style={styles.flex}>
            <AccessibleTextInput
              label={t('schedule.date')}
              placeholder="DD/MM/AAAA"
              icon={CalendarDays}
              value={dateText}
              onChangeText={(value) => setDateText(formatDateInput(value))}
              keyboardType="number-pad"
              maxLength={10}
            />
          </View>
          <View style={styles.timeField}>
            <AccessibleTextInput
              label={t('schedule.time')}
              placeholder="HH:MM"
              icon={Clock3}
              value={timeText}
              onChangeText={(value) => setTimeText(formatTimeInput(value))}
              keyboardType="number-pad"
              maxLength={5}
            />
          </View>
        </View>

        <AccessibleText variant="subtitle" weight="extrabold" style={styles.sectionTitle}>
          {t('schedule.meetingPointSection')}
        </AccessibleText>

        <AccessibleTextInput
          label={t('schedule.meetingPoint')}
          placeholder={t('schedule.meetingPointPlaceholder')}
          icon={MapPin}
          value={meetingQuery}
          onChangeText={(value) => {
            setMeetingQuery(value);
            setMeetingPointCoords(null);
            setMeetingPointLabel('');
          }}
          autoCapitalize="sentences"
        />

        <View style={styles.actionRow}>
          <AccessibleButton
            label={t('schedule.searchMeetingPoint')}
            icon={Search}
            variant="secondary"
            loading={isSearching}
            disabled={meetingQuery.trim().length < 3}
            onPress={() => void searchAddress(meetingQuery)}
            style={styles.flexButton}
          />
          <AccessibleButton
            label={t('schedule.useCurrentLocation')}
            icon={LocateFixed}
            variant="soft"
            loading={isLocating}
            onPress={() => void useCurrentLocation()}
            style={styles.flexButton}
          />
        </View>

        {searchError === 'offline' ? (
          <InlineMessage message={t('schedule.offline')} tone="warning" />
        ) : null}
        {searchError === 'generic' ? (
          <InlineMessage message={t('schedule.searchError')} tone="error" />
        ) : null}
        {searchError === 'tooShort' ? (
          <InlineMessage message={t('schedule.tooShort')} tone="info" />
        ) : null}

        {suggestions.length > 0 ? (
          <View style={styles.suggestions}>
            <AccessibleText variant="caption" weight="bold" color={c.textSecondary}>
              {t('schedule.results')}
            </AccessibleText>
            {suggestions.slice(0, 5).map((item) => (
              <Pressable
                key={item.id}
                onPress={() => selectMeetingPoint(item)}
                accessibilityRole="button"
                accessibilityLabel={t('schedule.selectMeetingPoint', {
                  point: item.secondaryLabel ? `${item.label}, ${item.secondaryLabel}` : item.label,
                })}
                style={[styles.suggestion, { borderColor: c.border, backgroundColor: c.surfaceAlt }]}
              >
                <Icon icon={MapPin} size={18} color={c.primary} />
                <View style={styles.flex}>
                  <AccessibleText variant="body" weight="bold">
                    {item.label}
                  </AccessibleText>
                  {item.secondaryLabel ? (
                    <AccessibleText variant="caption" color={c.textSecondary}>
                      {item.secondaryLabel}
                    </AccessibleText>
                  ) : null}
                </View>
              </Pressable>
            ))}
          </View>
        ) : null}

        {meetingPointCoords ? (
          <InlineMessage
            message={t('schedule.pointSelected', { radius: scheduleService.radiusMeters })}
            tone="info"
          />
        ) : null}

        {error ? <InlineMessage message={error} tone="error" /> : null}

        <AccessibleButton
          label={t('schedule.save')}
          icon={CalendarDays}
          size="lg"
          loading={saving}
          onPress={() => void save()}
          style={styles.saveButton}
        />
      </Card>

      <Card style={styles.ruleCard}>
        <AccessibleText variant="subtitle" weight="extrabold">
          {t('schedule.alertRuleTitle')}
        </AccessibleText>
        <AccessibleText variant="body" color={c.textSecondary}>
          {t('schedule.alertRule', { radius: scheduleService.radiusMeters })}
        </AccessibleText>
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  formCard: { padding: 16, gap: 0 },
  formHint: { marginTop: 4, marginBottom: 16 },
  row: { flexDirection: 'row', gap: 10 },
  timeField: { width: 140 },
  sectionTitle: { marginTop: 4, marginBottom: 14 },
  actionRow: { gap: 10, marginBottom: 4 },
  flexButton: { flex: 1 },
  suggestions: { gap: 8, marginTop: 2, marginBottom: 8 },
  suggestion: {
    minHeight: 60,
    borderWidth: 1,
    borderRadius: 14,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  saveButton: { marginTop: 8 },
  savedCard: {
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  savedIcon: {
    width: 46,
    height: 46,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  savedTexts: { flex: 1, gap: 2 },
  deleteButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ruleCard: { padding: 16, gap: 8, marginTop: 16 },
});

