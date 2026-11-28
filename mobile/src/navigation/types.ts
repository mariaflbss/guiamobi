/**
 * Tipos das rotas de navegação, usados pelo React Navigation para checar
 * em tempo de compilação os parâmetros passados entre telas.
 */

export type AuthStackParamList = {
  Splash: undefined;
  Login: undefined;
  Register: undefined;
  PrivacyPolicy: undefined;
  ForgotPassword: undefined;
  // Alcançável pelo link do e-mail (deep link) ou manualmente a partir de ForgotPassword
  ResetPassword: { token?: string } | undefined;
};

export type AppTabParamList = {
  Home: undefined;
  Routes: undefined;
  Favorites: undefined;
  History: undefined;
  Settings: undefined;
};

export interface RouteSearchPoint {
  label: string;
  latitude: number;
  longitude: number;
}

export interface RouteDetailParams {
  lineId: string;
  lineCode: string;
  lineName: string;
  boardingStopId?: string;
  alightingStopId?: string;
  durationMinutes?: number;
  stopsCount?: number;
  nextDeparture?: string | null;
  originLabel?: string;
  destinationLabel?: string;
  originLatitude?: number;
  originLongitude?: number;
  destinationLatitude?: number;
  destinationLongitude?: number;
  shape?: { latitude: number; longitude: number }[];
  stops?: import('../types/routes').LineStopDetail[];
  simulation?: boolean;
  offlineSaved?: boolean;
}

export interface TripSummary {
  originLabel: string;
  lineCode: string;
  lineName: string;
  destinationLabel: string;
  durationMinutes: number | null;
  stopsCount: number | null;
  startedAt: string;
}

export type AppStackParamList = {
  MainTabs: { screen?: keyof AppTabParamList } | undefined;
  PlaceSearch: {
    field: 'origin' | 'destination';
    autoStartVoice?: boolean;
  };
  RoutesFound: {
    origin: RouteSearchPoint;
    destination: RouteSearchPoint;
    historyId?: string;
    reroute?: boolean;
  };
  RouteDetail: RouteDetailParams;
  Tracking: RouteDetailParams & {
    boardingStopId: string;
    alightingStopId: string;
  };
  StopAlert: { stopName: string };
  Arrival: { placeName: string; trip: TripSummary };
  AddFavorite: undefined;
  Help: { openKey?: string } | undefined;
  EditProfile: undefined;
  ChangePassword: undefined;
  Tutorial: { firstAccess?: boolean } | undefined;
  Notifications: undefined;
  ScheduleTrip: undefined;
  ScheduledTrips: undefined;
  CompletedTrips: undefined;
  ConsultedTrips: undefined;
  FutureTripSimulation: undefined;
};
