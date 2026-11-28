import * as Calendar from 'expo-calendar/legacy';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { secureStorageService } from '../storage/secureStorageService';
import { getNotificationsModule } from '../notifications/notificationRuntime';

export interface ScheduledTripInput {
  destination: string;
  startsAt: string;
  meetingPointLabel: string;
  latitude: number;
  longitude: number;
}

export interface ScheduledTrip extends ScheduledTripInput {
  id: string;
  calendarEventId: string;
  reminderNotificationId: string | null;
  radiusMeters: number;
  createdAt: string;
  proximityAlertedAt: string | null;
}

const STORAGE_KEY = 'guiamobi.scheduledTrips';
const LEGACY_STORAGE_KEY = 'guiamobi.scheduledTrip';
export const SCHEDULE_GEOFENCE_TASK = 'guiamobi-scheduled-trip-geofence';
const GEOFENCE_RADIUS_METERS = 300;
const ALERT_WINDOW_BEFORE_MS = 30 * 60 * 1000;
const ALERT_WINDOW_AFTER_MS = 2 * 60 * 60 * 1000;
const REMINDER_BEFORE_MS = 15 * 60 * 1000;

interface GeofenceTaskData {
  eventType?: Location.GeofencingEventType;
  region?: Location.LocationRegion;
}

async function getStoredTrips(): Promise<ScheduledTrip[]> {
  const current = await secureStorageService.getObject<ScheduledTrip[]>(STORAGE_KEY);
  if (Array.isArray(current)) {
    return current.map((item) => ({ ...item, proximityAlertedAt: item.proximityAlertedAt ?? null }));
  }

  const legacy = await secureStorageService.getObject<ScheduledTrip & { proximityAlertedAt?: string | null }>(LEGACY_STORAGE_KEY);
  if (!legacy) return [];

  const migrated: ScheduledTrip = { ...legacy, proximityAlertedAt: legacy.proximityAlertedAt ?? null };
  await secureStorageService.setObject(STORAGE_KEY, [migrated]);
  await secureStorageService.removeItem(LEGACY_STORAGE_KEY);
  return [migrated];
}

async function setStoredTrips(trips: ScheduledTrip[]): Promise<void> {
  if (trips.length === 0) {
    await secureStorageService.removeItem(STORAGE_KEY);
    return;
  }
  await secureStorageService.setObject(STORAGE_KEY, trips);
}

async function syncGeofences(trips: ScheduledTrip[]): Promise<void> {
  try {
    if (await Location.hasStartedGeofencingAsync(SCHEDULE_GEOFENCE_TASK)) {
      await Location.stopGeofencingAsync(SCHEDULE_GEOFENCE_TASK);
    }
  } catch {
    // Continua tentando configurar a lista atual.
  }

  if (trips.length === 0) return;

  await Location.startGeofencingAsync(
    SCHEDULE_GEOFENCE_TASK,
    trips.map((trip) => ({
      identifier: trip.id,
      latitude: trip.latitude,
      longitude: trip.longitude,
      radius: trip.radiusMeters,
      notifyOnEnter: true,
      notifyOnExit: false,
    })),
  );
}

/**
 * US20: ao entrar no raio de até 300 m do ponto de encontro, o aparelho
 * recebe um aviso quando a viagem está na janela definida:
 * 30 minutos antes até 2 horas depois do horário agendado.
 */
TaskManager.defineTask(SCHEDULE_GEOFENCE_TASK, async ({ data, error }) => {
  if (error) return;

  const taskData = (data ?? {}) as GeofenceTaskData;
  if (taskData.eventType !== Location.GeofencingEventType.Enter) return;
  const scheduleId = taskData.region?.identifier;
  if (!scheduleId) return;

  const scheduledTrips = await getStoredTrips();
  const index = scheduledTrips.findIndex((item) => item.id === scheduleId);
  if (index < 0) return;

  const scheduled = scheduledTrips[index];
  if (scheduled.proximityAlertedAt) return;

  const startsAt = new Date(scheduled.startsAt).getTime();
  const now = Date.now();
  if (now < startsAt - ALERT_WINDOW_BEFORE_MS || now > startsAt + ALERT_WINDOW_AFTER_MS) return;

  const Notifications = getNotificationsModule();
  if (!Notifications) return;

  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Ponto de encontro próximo',
        body: `Você está a até ${scheduled.radiusMeters} metros de ${scheduled.meetingPointLabel}. Viagem para ${scheduled.destination}.`,
        data: { scheduleId: scheduled.id },
      },
      trigger: null,
    });

    scheduledTrips[index] = { ...scheduled, proximityAlertedAt: new Date().toISOString() };
    await setStoredTrips(scheduledTrips);
  } catch {
    // A falha do aviso não altera a agenda salva.
  }
});

async function requestCalendarAccess(): Promise<void> {
  const current = await Calendar.getCalendarPermissionsAsync();
  if (current.granted) return;

  const result = await Calendar.requestCalendarPermissionsAsync();
  if (!result.granted) throw new Error('Permissão do calendário negada.');
}

async function getWritableCalendarId(): Promise<string> {
  const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
  const writable = calendars.find((calendar) => calendar.allowsModifications);
  if (!writable) throw new Error('Nenhum calendário disponível para criar o evento.');
  return writable.id;
}

async function requestLocationAccess(): Promise<void> {
  const foreground = await Location.getForegroundPermissionsAsync();
  if (!foreground.granted) {
    const result = await Location.requestForegroundPermissionsAsync();
    if (!result.granted) throw new Error('Permissão de localização negada.');
  }

  const background = await Location.getBackgroundPermissionsAsync();
  if (!background.granted) {
    const result = await Location.requestBackgroundPermissionsAsync();
    if (!result.granted) {
      throw new Error('Permissão de localização em segundo plano negada. Ela é necessária para avisar quando você estiver perto do ponto de encontro.');
    }
  }
}

async function cancelOneTrip(trip: ScheduledTrip): Promise<void> {
  const Notifications = getNotificationsModule();

  if (Notifications && trip.reminderNotificationId) {
    try {
      await Notifications.cancelScheduledNotificationAsync(trip.reminderNotificationId);
    } catch {
      // O lembrete pode já ter sido entregue/cancelado.
    }
  }

  try {
    await Calendar.deleteEventAsync(trip.calendarEventId);
  } catch {
    // O usuário pode ter removido o evento diretamente no calendário.
  }
}

async function scheduleReminder(startsAt: Date, destination: string): Promise<string | null> {
  const Notifications = getNotificationsModule();
  if (!Notifications) return null;

  const reminderAt = new Date(startsAt.getTime() - REMINDER_BEFORE_MS);
  if (reminderAt.getTime() <= Date.now()) return null;

  try {
    return await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Viagem agendada',
        body: `Sua viagem para ${destination} está prevista para daqui a 15 minutos.`,
        data: { type: 'scheduled-trip' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: reminderAt,
      },
    });
  } catch {
    return null;
  }
}

export const scheduleService = {
  radiusMeters: GEOFENCE_RADIUS_METERS,

  async list(): Promise<ScheduledTrip[]> {
    const trips = await getStoredTrips();
    return trips.sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
  },

  async get(): Promise<ScheduledTrip | null> {
    const trips = await getStoredTrips();
    return trips[0] ?? null;
  },

  async create(input: ScheduledTripInput): Promise<ScheduledTrip> {
    const startsAt = new Date(input.startsAt);
    if (!Number.isFinite(startsAt.getTime()) || startsAt.getTime() <= Date.now()) {
      throw new Error('Escolha uma data e horário futuros.');
    }

    await requestCalendarAccess();

    const Notifications = getNotificationsModule();
    if (!Notifications) {
      throw new Error('As notificações do sistema estão indisponíveis neste ambiente. Use a versão instalada do GuiaMobi.');
    }

    const permission = await Notifications.getPermissionsAsync();
    if (!permission.granted) {
      const requested = await Notifications.requestPermissionsAsync();
      if (!requested.granted) throw new Error('Permissão de notificações negada.');
    }

    await requestLocationAccess();

    const calendarId = await getWritableCalendarId();
    const calendarEventId = await Calendar.createEventAsync(calendarId, {
      title: `Viagem para ${input.destination}`,
      startDate: startsAt,
      endDate: new Date(startsAt.getTime() + 60 * 60 * 1000),
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      location: input.meetingPointLabel,
      notes:
        `Agendada pelo GuiaMobi.\n` +
        `Destino: ${input.destination}\n` +
        `Ponto de encontro: ${input.meetingPointLabel}`,
    });

    const id = `trip-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const scheduled: ScheduledTrip = {
      ...input,
      id,
      calendarEventId,
      reminderNotificationId: null,
      radiusMeters: GEOFENCE_RADIUS_METERS,
      createdAt: new Date().toISOString(),
      proximityAlertedAt: null,
    };

    scheduled.reminderNotificationId = await scheduleReminder(startsAt, input.destination);

    const currentTrips = await getStoredTrips();
    const nextTrips = [...currentTrips, scheduled];

    try {
      await setStoredTrips(nextTrips);
      await syncGeofences(nextTrips);
    } catch (error) {
      await setStoredTrips(currentTrips);
      if (scheduled.reminderNotificationId) {
        try {
          await Notifications.cancelScheduledNotificationAsync(scheduled.reminderNotificationId);
        } catch {
          // Ignorado.
        }
      }
      try {
        await Calendar.deleteEventAsync(calendarEventId);
      } catch {
        // Ignorado.
      }
      throw new Error(
        error instanceof Error
          ? `Não foi possível ativar o alerta por proximidade: ${error.message}`
          : 'Não foi possível ativar o alerta por proximidade.',
      );
    }

    return scheduled;
  },

  async cancel(id?: string): Promise<void> {
    const currentTrips = await getStoredTrips();

    if (!id) {
      for (const trip of currentTrips) await cancelOneTrip(trip);
      await setStoredTrips([]);
      await syncGeofences([]);
      return;
    }

    const trip = currentTrips.find((item) => item.id === id);
    if (!trip) return;

    await cancelOneTrip(trip);
    const nextTrips = currentTrips.filter((item) => item.id !== id);
    await setStoredTrips(nextTrips);
    await syncGeofences(nextTrips);
  },
};
