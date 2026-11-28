import React from 'react';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { ScreenContainer } from '../components/ScreenContainer';
import { ScreenHeader } from '../components/ScreenHeader';
import { AccessibleText } from '../components/AccessibleText';
import { RecentRouteRow } from '../components/RecentRouteRow';
import { useSearchHistory } from '../hooks/useSearchHistory';
import { useAccessibility } from '../contexts/AccessibilityContext';
import { useStatusBarStyle } from '../hooks/useStatusBarStyle';
import { AppStackParamList } from '../navigation/types';
import { SearchHistoryItem } from '../types/favorites';
import { playClickSound } from '../services/feedback/clickService';

export function ConsultedTripsScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const { theme } = useAccessibility();
  const { history } = useSearchHistory();
  useStatusBarStyle('light');

  function repeat(item: SearchHistoryItem) {
    playClickSound();
    navigation.navigate('RoutesFound', {
      origin: { label: item.originLabel, latitude: item.originLatitude, longitude: item.originLongitude },
      destination: { label: item.destinationLabel, latitude: item.destinationLatitude, longitude: item.destinationLongitude },
      historyId: item.id,
    });
  }

  return (
    <ScreenContainer scroll header={<ScreenHeader title={t('history.consultedButton')} subtitle={t('history.consultedSubtitle')} onBack={() => navigation.goBack()} />}>
      {history.length === 0 ? (
        <AccessibleText variant="body" color={theme.colors.textSecondary}>{t('history.emptyConsulted')}</AccessibleText>
      ) : history.map((item) => (
        <RecentRouteRow key={item.id} item={item} onPress={() => repeat(item)} hint={t('history.selectHint')} />
      ))}
    </ScreenContainer>
  );
}
