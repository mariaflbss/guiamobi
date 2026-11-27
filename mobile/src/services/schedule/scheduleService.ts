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
}

const STORAGE_KEY = 'guiamobi.scheduledTrip';
export const SCHEDULE_GEOFENCE_TASK = 'guiamobi-scheduled-trip-geofence';
const GEOFENCE_RADIUS_METERS = 300;
const ALERT_WINDOW_BEFORE_MS = 30 * 60 * 1000;
const ALERT_WINDOW_AFTER_MS = 2 * 60 * 60 * 1000;
const REMINDER_BEFORE_MS = 15 * 60 * 1000;

interface GeofenceTaskData {
  eventType?: Location.GeofencingEventType;
  region?: Location.LocationRegion;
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

  const scheduled = await secureStorageService.getObject<ScheduledTrip>(STORAGE_KEY);
  if (!scheduled || taskData.region?.identifier !== scheduled.id) return;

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
    await Location.stopGeofencingAsync(SCHEDULE_GEOFENCE_TASK);
  } catch {
    // A falha do aviso não altera a agenda salva.
  }
});

async function requestCalendarAccess(): Promise<void> {
  const current = await Calendar.getCalendarPermissionsAsync();
  if (current.granted) return;

  const result = await Calendar.requestCalendarPermissionsAsync();
  if (!result.granted) {
    throw new Error('Permissão do calendário negada.');
  }
}

async function getWritableCalendarId(): Promise<string> {
  const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
  const writable = calendars.find((calendar) => calendar.allowsModifications);

  if (!writable) {
    throw new Error('Nenhum calendário disponível para criar o evento.');
  }

  return writable.id;
}

async function requestLocationAccess(): Promise<void> {
  const foreground = await Location.getForegroundPermissionsAsync();
  if (!foreground.granted) {
    const result = await Location.requestForegroundPermissionsAsync();
    if (!result.granted) {
      throw new Error('Permissão de localização negada.');
    }
  }

  const background = await Location.getBackgroundPermissionsAsync();
  if (!background.granted) {
    const result = await Location.requestBackgroundPermissionsAsync();
    if (!result.granted) {
      throw new Error('Permissão de localização em segundo plano negada. Ela é necessária para avisar quando você estiver perto do ponto de encontro.');
    }
  }
}

async function cancelPreviousSchedule(): Promise<void> {
  const previous = await secureStorageService.getObject<ScheduledTrip>(STORAGE_KEY);
  if (!previous) return;

  const Notifications = getNotificationsModule();

  if (Notifications && previous.reminderNotificationId) {
    try {
      await Notifications.cancelScheduledNotificationAsync(previous.reminderNotificationId);
    } catch {
      // O lembrete pode já ter sido entregue/cancelado.
    }
  }

  try {
    await Calendar.deleteEventAsync(previous.calendarEventId);
  } catch {
    // O usuário pode ter removido o evento diretamente no calendário.
  }

  try {
    if (await Location.hasStartedGeofencingAsync(SCHEDULE_GEOFENCE_TASK)) {
      await Location.stopGeofencingAsync(SCHEDULE_GEOFENCE_TASK);
    }
  } catch {
    // Não impede a substituição da agenda local.
  }

  await secureStorageService.removeItem(STORAGE_KEY);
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

  async get(): Promise<ScheduledTrip | null> {
    return secureStorageService.getObject<ScheduledTrip>(STORAGE_KEY);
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
      if (!requested.granted) {
        throw new Error('Permissão de notificações negada.');
      }
    }

    await requestLocationAccess();
    await cancelPreviousSchedule();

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

    const id = `trip-${Date.now()}`;

    const scheduled: ScheduledTrip = {
      ...input,
      id,
      calendarEventId,
      reminderNotificationId: null,
      radiusMeters: GEOFENCE_RADIUS_METERS,
      createdAt: new Date().toISOString(),
    };

    scheduled.reminderNotificationId = await scheduleReminder(startsAt, input.destination);

    await secureStorageService.setObject(STORAGE_KEY, scheduled);

    try {
      await Location.startGeofencingAsync(SCHEDULE_GEOFENCE_TASK, [
        {
          identifier: id,
          latitude: input.latitude,
          longitude: input.longitude,
          radius: GEOFENCE_RADIUS_METERS,
          notifyOnEnter: true,
          notifyOnExit: false,
        },
      ]);
    } catch (error) {
      await secureStorageService.removeItem(STORAGE_KEY);
      if (scheduled.reminderNotificationId) {
        const Notifications = getNotificationsModule();
        try {
          await Notifications?.cancelScheduledNotificationAsync(scheduled.reminderNotificationId);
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

    await secureStorageService.setObject(STORAGE_KEY, scheduled);
    return scheduled;
  },

  async cancel(): Promise<void> {
    await cancelPreviousSchedule();
  },
};
