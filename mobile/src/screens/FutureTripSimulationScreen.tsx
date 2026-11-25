import React from 'react';
import { StyleSheet, View } from 'react-native';
import { CalendarClock, Clock3, MapPin, Route as RouteIcon, Users } from 'lucide-react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { ScreenContainer } from '../components/ScreenContainer';
import { ScreenHeader } from '../components/ScreenHeader';
import { AccessibleText } from '../components/AccessibleText';
import { AccessibleButton } from '../components/AccessibleButton';
import { AccessibleTextInput } from '../components/AccessibleTextInput';
import { Card } from '../components/Card';
import { InlineMessage } from '../components/InlineMessage';
import { Icon } from '../components/Icon';
import { useAccessibility } from '../contexts/AccessibilityContext';
import { useSearchHistory } from '../hooks/useSearchHistory';
import { useStatusBarStyle } from '../hooks/useStatusBarStyle';
import { routesService } from '../services/api/routesService';
import {
  buildFutureTripSimulation,
  pickSimulationRoute,
  FutureTripSimulation,
} from '../services/simulation/futureTripSimulationService';
import { AppStackParamList } from '../navigation/types';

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

function parseFutureDateTime(dateText: string, timeText: string): Date | null {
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

function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'full',
    timeStyle: 'short',
  }).format(new Date(iso));
}

function formatValue(value: number | null, suffix = ''): string {
  return value == null ? '—' : `${value}${suffix}`;
}

export function FutureTripSimulationScreen() {
  const { t } = useTranslation();
  const { theme, announce } = useAccessibility();
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const { lastRoute } = useSearchHistory();
  const [dateText, setDateText] = React.useState('');
  const [timeText, setTimeText] = React.useState('');
  const [error, setError] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [simulation, setSimulation] = React.useState<FutureTripSimulation | null>(null);

  useStatusBarStyle('light');
  const c = theme.colors;

  async function simulate() {
    setError('');
    setSimulation(null);

    if (!lastRoute) {
      setError(t('simulation.noRoute'));
      return;
    }

    const targetAt = parseFutureDateTime(dateText, timeText);
    if (!targetAt) {
      setError(t('simulation.dateTimeInvalid'));
      return;
    }

    if (targetAt.getTime() <= Date.now()) {
      setError(t('simulation.dateTimePast'));
      return;
    }

    setLoading(true);
    try {
      const options = await routesService.searchRoutes(
        {
          latitude: lastRoute.originLatitude,
          longitude: lastRoute.originLongitude,
        },
        {
          latitude: lastRoute.destinationLatitude,
          longitude: lastRoute.destinationLongitude,
        },
      ).catch(() => []);

      const selected = pickSimulationRoute(options, lastRoute.lineCode);
      const result = buildFutureTripSimulation(
        {
          originLabel: lastRoute.originLabel,
          destinationLabel: lastRoute.destinationLabel,
          lineCode: selected?.lineCode ?? lastRoute.lineCode,
          lineName: selected?.lineName ?? null,
          durationMinutes: selected?.durationMinutes ?? lastRoute.durationMinutes,
          stopsCount: selected?.stopsCount ?? null,
        },
        targetAt,
      );

      setSimulation(result);
      announce(t('simulation.resultReady'), { haptic: 'success' });
    } catch {
      setError(t('simulation.error'));
    } finally {
      setLoading(false);
    }
  }

  const occupancyTone =
    simulation?.occupancy.level === 'veryHigh'
      ? c.error
      : simulation?.occupancy.level === 'high'
        ? c.warning
        : simulation?.occupancy.level === 'moderate'
          ? c.primary
          : c.successButton;

  return (
    <ScreenContainer
      scroll
      header={
        <ScreenHeader
          title={t('simulation.title')}
          subtitle={t('simulation.subtitle')}
          onBack={() => navigation.goBack()}
        />
      }
    >
      <InlineMessage message={t('simulation.simulatedData')} tone="info" />

      {!lastRoute ? (
        <Card style={styles.card}>
          <Icon icon={RouteIcon} size={26} color={c.primary} />
          <AccessibleText variant="subtitle" weight="extrabold" style={styles.cardTitle}>
            {t('simulation.routeRequiredTitle')}
          </AccessibleText>
          <AccessibleText variant="body" color={c.textSecondary}>
            {t('simulation.routeRequiredBody')}
          </AccessibleText>
          <AccessibleButton
            label={t('simulation.goHome')}
            onPress={() => navigation.navigate('MainTabs', { screen: 'Home' })}
            style={styles.button}
          />
        </Card>
      ) : (
        <Card style={styles.card}>
          <AccessibleText variant="subtitle" weight="extrabold">
            {t('simulation.formTitle')}
          </AccessibleText>

          <AccessibleText variant="caption" color={c.textSecondary} style={styles.hint}>
            {t('simulation.formHint')}
          </AccessibleText>

          <AccessibleTextInput
            label={t('simulation.date')}
            placeholder="DD/MM/AAAA"
            icon={CalendarClock}
            keyboardType="number-pad"
            maxLength={10}
            value={dateText}
            onChangeText={(value) => setDateText(formatDateInput(value))}
          />

          <AccessibleTextInput
            label={t('simulation.time')}
            placeholder="HH:MM"
            icon={Clock3}
            keyboardType="number-pad"
            maxLength={5}
            value={timeText}
            onChangeText={(value) => setTimeText(formatTimeInput(value))}
          />

          <AccessibleButton
            label={t('simulation.simulate')}
            icon={CalendarClock}
            loading={loading}
            disabled={!dateText.trim() || !timeText.trim()}
            onPress={() => void simulate()}
            size="lg"
          />
        </Card>
      )}

      {error ? <InlineMessage message={error} tone="error" /> : null}

      {simulation ? (
        <Card style={styles.resultCard}>
          <AccessibleText variant="subtitle" weight="extrabold">
            {t('simulation.resultTitle')}
          </AccessibleText>

          <View style={styles.summaryRow}>
            <Icon icon={MapPin} size={20} color={c.primary} />
            <View style={styles.flex}>
              <AccessibleText variant="caption" color={c.textSecondary}>
                {t('simulation.routeLabel')}
              </AccessibleText>
              <AccessibleText variant="body" weight="bold">
                {simulation.originLabel} → {simulation.destinationLabel}
              </AccessibleText>
            </View>
          </View>

          <View style={styles.summaryRow}>
            <Icon icon={Clock3} size={20} color={c.primary} />
            <View style={styles.flex}>
              <AccessibleText variant="caption" color={c.textSecondary}>
                {t('simulation.datetimeLabel')}
              </AccessibleText>
              <AccessibleText variant="body" weight="bold">
                {formatDateTime(simulation.targetAt)}
              </AccessibleText>
            </View>
          </View>

          <View style={styles.summaryRow}>
            <Icon icon={RouteIcon} size={20} color={c.primary} />
            <View style={styles.flex}>
              <AccessibleText variant="caption" color={c.textSecondary}>
                {t('simulation.lineLabel')}
              </AccessibleText>
              <AccessibleText variant="body" weight="bold">
                {simulation.lineCode ?? t('simulation.routeEstimated')}
                {simulation.lineName ? ` · ${simulation.lineName}` : ''}
              </AccessibleText>
            </View>
          </View>

          <View style={styles.metricsRow}>
            <View style={[styles.metric, { backgroundColor: c.surfaceAlt }]}>
              <AccessibleText variant="caption" color={c.textSecondary}>
                {t('simulation.durationLabel')}
              </AccessibleText>
              <AccessibleText variant="body" weight="extrabold">
                {formatValue(simulation.durationMinutes, ` ${t('simulation.minutes')}`)}
              </AccessibleText>
            </View>
            <View style={[styles.metric, { backgroundColor: c.surfaceAlt }]}>
              <AccessibleText variant="caption" color={c.textSecondary}>
                {t('simulation.stopsLabel')}
              </AccessibleText>
              <AccessibleText variant="body" weight="extrabold">
                {formatValue(simulation.stopsCount)}
              </AccessibleText>
            </View>
          </View>

          <View style={[styles.occupancyCard, { borderColor: occupancyTone }]}>
            <View style={styles.occupancyHeader}>
              <Icon icon={Users} size={22} color={occupancyTone} />
              <View style={styles.flex}>
                <AccessibleText variant="caption" color={c.textSecondary}>
                  {t('simulation.occupancyLabel')}
                </AccessibleText>
                <AccessibleText variant="subtitle" weight="extrabold" color={occupancyTone}>
                  {t(`simulation.occupancy.${simulation.occupancy.level}`)}
                </AccessibleText>
              </View>
              <AccessibleText variant="body" weight="extrabold" color={occupancyTone}>
                {simulation.occupancy.percentage}%
              </AccessibleText>
            </View>
            <AccessibleText variant="caption" color={c.textSecondary}>
              {t('simulation.occupancyBasis', { basis: simulation.occupancy.basis })}
            </AccessibleText>
          </View>
        </Card>
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 16,
    gap: 12,
    marginBottom: 16,
  },
  resultCard: {
    padding: 16,
    gap: 14,
    marginBottom: 24,
  },
  cardTitle: {
    marginTop: 4,
  },
  hint: {
    marginTop: -4,
  },
  button: {
    marginTop: 4,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  metric: {
    flex: 1,
    borderRadius: 14,
    padding: 12,
    gap: 4,
  },
  occupancyCard: {
    borderWidth: 1.5,
    borderRadius: 16,
    padding: 14,
    gap: 8,
  },
  occupancyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  flex: {
    flex: 1,
  },
});
