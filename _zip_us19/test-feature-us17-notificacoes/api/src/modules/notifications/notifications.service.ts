import { prisma } from '../../database/prisma';
import { getRealtimeProvider } from '../../integrations/gtfsRealtime';
import { ServiceAlert } from '../../integrations/gtfsRealtime/realtimeProvider.interface';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const ALERTS_CACHE_TTL_MS = 20_000;
let alertsCache: { at: number; alerts: ServiceAlert[] } | null = null;

type DevLineAlert = {
  id: string;
  lineId: string;
  kind: LineNoticeKind;
  title: string;
  body: string;
};

const devLineAlerts = new Map<string, DevLineAlert>();
const devAlertSequence = new Map<string, number>();

type PushMessage = {
  to: string;
  title: string;
  body: string;
  data: Record<string, string>;
  sound: 'default';
  priority: 'default' | 'high';
  channelId: string;
};

export type LineNoticeKind = 'interruption' | 'detour' | 'change';

export interface LineNoticeDto {
  id: string;
  lineId: string;
  kind: LineNoticeKind;
  headerText: string | null;
  descriptionText: string | null;
}

export interface SubscriptionsState {
  enabled: boolean;
  lines: { lineId: string; code: string; name: string }[];
}

async function loadServiceAlerts(): Promise<ServiceAlert[]> {
  const realtime = getRealtimeProvider();
  try {
    const availability = await realtime.getAvailability();
    if (!availability.serviceAlertsAvailable) return [];
    if (alertsCache && Date.now() - alertsCache.at < ALERTS_CACHE_TTL_MS) return alertsCache.alerts;
    const alerts = await realtime.getServiceAlerts();
    alertsCache = { at: Date.now(), alerts };
    return alerts;
  } catch {
    return alertsCache?.alerts ?? [];
  }
}

export function classifyAlert(alert: Pick<ServiceAlert, 'effect' | 'headerText' | 'descriptionText'>): LineNoticeKind {
  if (alert.effect === 'NO_SERVICE') return 'interruption';
  if (alert.effect === 'DETOUR') return 'detour';
  if (alert.effect === 'OTHER') return 'change';

  const text = `${alert.headerText} ${alert.descriptionText ?? ''}`.toLocaleLowerCase('pt-BR');
  if (/desvi/.test(text)) return 'detour';
  if (/interromp|interrup|suspens|suspend|sem opera|paralis|não circula|nao circula/.test(text)) return 'interruption';
  return 'change';
}

function statusNotice(line: { id: string; status: { status: string; delayMinutes: number | null; reason: string | null; updatedAt: Date } | null }) {
  if (!line.status || line.status.status === 'OPERATIONAL') return null;
  const delayed = line.status.status === 'DELAYED';
  const delayText = delayed && line.status.delayMinutes ? `Atraso de cerca de ${line.status.delayMinutes} min.` : null;
  return {
    id: `status:${line.status.status}:${line.status.updatedAt.getTime()}`,
    lineId: line.id,
    kind: (delayed ? 'change' : 'interruption') as LineNoticeKind,
    headerText: null,
    descriptionText: [delayText, line.status.reason].filter(Boolean).join(' ') || null,
  };
}


function eventIdentity(prefix: string, value: string): string {
  let hash = 5381;
  for (let index = 0; index < value.length; index += 1) {
    hash = ((hash * 33) ^ value.charCodeAt(index)) >>> 0;
  }
  return `${prefix}:${hash.toString(36)}`;
}

function defaultDevAlertText(code: string, kind: LineNoticeKind): { title: string; body: string } {
  if (kind === 'interruption') {
    return {
      title: `Linha ${code} interrompida`,
      body: `Há uma interrupção operacional na linha ${code}.`,
    };
  }
  if (kind === 'detour') {
    return {
      title: `Desvio na linha ${code}`,
      body: `Há um desvio operacional na linha ${code}.`,
    };
  }
  return {
    title: `Alteração na linha ${code}`,
    body: `Há uma alteração operacional na linha ${code}.`,
  };
}

export const notificationsService = {
  async getSubscriptions(userId: string): Promise<SubscriptionsState> {
    const [preference, subscriptions] = await Promise.all([
      prisma.userNotificationPreference.findUnique({ where: { userId } }),
      prisma.lineSubscription.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        include: { line: { select: { id: true, code: true, name: true } } },
      }),
    ]);

    return {
      enabled: preference?.enabled ?? false,
      lines: subscriptions.map((item) => ({ lineId: item.line.id, code: item.line.code, name: item.line.name })),
    };
  },

  async replaceSubscriptions(userId: string, enabled: boolean, lineIds: string[]): Promise<SubscriptionsState> {
    const uniqueIds = Array.from(new Set(lineIds));
    const validLines = uniqueIds.length
      ? await prisma.transitLine.findMany({ where: { id: { in: uniqueIds } }, select: { id: true } })
      : [];
    const validIds = validLines.map((line) => line.id);

    await prisma.$transaction([
      prisma.userNotificationPreference.upsert({
        where: { userId },
        create: { userId, enabled },
        update: { enabled },
      }),
      prisma.lineSubscription.deleteMany({ where: { userId, lineId: { notIn: validIds } } }),
      ...validIds.map((lineId) =>
        prisma.lineSubscription.upsert({
          where: { userId_lineId: { userId, lineId } },
          create: { userId, lineId },
          update: {},
        })
      ),
    ]);

    return this.getSubscriptions(userId);
  },

  async registerDevice(userId: string, expoPushToken: string, platform: string): Promise<void> {
    await prisma.pushDevice.upsert({
      where: { expoPushToken },
      create: { userId, expoPushToken, platform },
      update: { userId, platform },
    });
  },

  async unregisterDevice(userId: string, expoPushToken: string): Promise<void> {
    await prisma.pushDevice.deleteMany({ where: { userId, expoPushToken } });
  },

  async getLineNotices(lineIds: string[]): Promise<LineNoticeDto[]> {
    if (lineIds.length === 0) return [];

    const lines = await prisma.transitLine.findMany({
      where: { id: { in: lineIds } },
      select: {
        id: true,
        code: true,
        gtfsRouteId: true,
        status: { select: { status: true, delayMinutes: true, reason: true, updatedAt: true } },
      },
    });

    const alerts = await loadServiceAlerts();
    const notices: LineNoticeDto[] = [];

    for (const line of lines) {
      const operational = statusNotice(line);
      if (operational) notices.push(operational);

      const devAlert = devLineAlerts.get(line.id);
      if (devAlert) {
        notices.push({
          id: devAlert.id,
          lineId: line.id,
          kind: devAlert.kind,
          headerText: devAlert.title,
          descriptionText: devAlert.body,
        });
      }

      if (line.gtfsRouteId) {
        for (const alert of alerts) {
          if (!alert.affectedLineIds.includes(line.gtfsRouteId)) continue;
          notices.push({
            id: eventIdentity(`alert:${alert.id}`, `${alert.headerText ?? ''}|${alert.descriptionText ?? ''}`),
            lineId: line.id,
            kind: classifyAlert(alert),
            headerText: alert.headerText,
            descriptionText: alert.descriptionText,
          });
        }
      }
    }

    return notices;
  },

  /** Consulta as fontes reais e envia push somente para usuários ativos e inscritos na linha afetada. */
  async checkServiceAlerts(): Promise<{ checked: number; sent: number }> {
    const subscriptions = await prisma.lineSubscription.findMany({
      where: {
        user: { notificationPreference: { enabled: true } },
      },
      include: {
        line: {
          select: {
            id: true,
            code: true,
            gtfsRouteId: true,
            status: { select: { status: true, delayMinutes: true, reason: true, updatedAt: true } },
          },
        },
        user: {
          select: {
            id: true,
            pushDevices: { select: { id: true, expoPushToken: true } },
          },
        },
      },
    });

    if (!subscriptions.length) return { checked: 0, sent: 0 };

    const alerts = await loadServiceAlerts();
    const seenLines = new Set<string>();
    const messages: Array<{ message: PushMessage; userId: string; lineId: string; alertId: string }> = [];

    for (const subscription of subscriptions) {
      const devices = subscription.user.pushDevices;
      if (!devices.length) continue;
      const line = subscription.line;
      seenLines.add(line.id);

      const candidates: Array<{ id: string; kind: LineNoticeKind; title: string; body: string }> = [];
      const status = statusNotice(line);
      if (status) {
        candidates.push({
          id: status.id,
          kind: status.kind,
          title: status.kind === 'interruption' ? `Linha ${line.code} interrompida` : `Alteração na linha ${line.code}`,
          body: status.descriptionText ?? 'Há uma alteração operacional nesta linha.',
        });
      }

      const devAlert = devLineAlerts.get(line.id);
      if (devAlert) {
        candidates.push({
          id: devAlert.id,
          kind: devAlert.kind,
          title: devAlert.title,
          body: devAlert.body,
        });
      }

      if (line.gtfsRouteId) {
        for (const alert of alerts) {
          if (!alert.affectedLineIds.includes(line.gtfsRouteId)) continue;
          candidates.push({
            id: eventIdentity(`alert:${alert.id}`, `${alert.headerText ?? ''}|${alert.descriptionText ?? ''}`),
            kind: classifyAlert(alert),
            title: alert.headerText || `Aviso na linha ${line.code}`,
            body: alert.descriptionText || 'Há uma alteração nesta linha.',
          });
        }
      }

      for (const candidate of candidates) {
        const delivered = await prisma.notificationDelivery.findUnique({
          where: {
            userId_lineId_alertId: {
              userId: subscription.user.id,
              lineId: line.id,
              alertId: candidate.id,
            },
          },
          select: { id: true },
        });
        if (delivered) continue;

        for (const device of devices) {
          messages.push({
            userId: subscription.user.id,
            lineId: line.id,
            alertId: candidate.id,
            message: {
              to: device.expoPushToken,
              title: candidate.title,
              body: candidate.body,
              data: { screen: 'Notifications', lineId: line.id, alertId: candidate.id, kind: candidate.kind },
              sound: 'default',
              priority: candidate.kind === 'interruption' ? 'high' : 'default',
              channelId: 'line-notices',
            },
          });
        }
      }
    }

    if (!messages.length) return { checked: seenLines.size, sent: 0 };

    let sent = 0;
    for (let index = 0; index < messages.length; index += 100) {
      const batch = messages.slice(index, index + 100);
      try {
        const response = await fetch(EXPO_PUSH_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(batch.map((item) => item.message)),
        });
        if (!response.ok) continue;

        const result = await response.json() as {
          data?: Array<{ status?: string; details?: { error?: string } }>;
        };

        for (let i = 0; i < batch.length; i += 1) {
          const item = batch[i];
          const ticket = result.data?.[i];
          if (ticket?.details?.error === 'DeviceNotRegistered') {
            await prisma.pushDevice.deleteMany({ where: { expoPushToken: item.message.to } });
            continue;
          }
          if (ticket?.status === 'ok') {
            const created = await prisma.notificationDelivery.createMany({
              data: [{ userId: item.userId, lineId: item.lineId, alertId: item.alertId }],
              skipDuplicates: true,
            });
            sent += created.count;
          }
        }
      } catch {
        // Push é complementar; falha de um lote não interrompe os demais.
      }
    }

    return { checked: seenLines.size, sent };
  },

  /**
   * Infraestrutura de teste somente em desenvolvimento: cria um alerta real
   * para o mesmo fluxo usado por Service Alerts, sem adicionar controles à UI.
   */
  async createDevTestAlert(
    lineId: string,
    kind: LineNoticeKind,
    title?: string,
    body?: string
  ): Promise<{ id: string; lineId: string; code: string }> {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Not available in production');
    }

    const line = await prisma.transitLine.findUnique({
      where: { id: lineId },
      select: { id: true, code: true },
    });
    if (!line) throw new Error('Linha não encontrada');

    const sequence = (devAlertSequence.get(line.id) ?? 0) + 1;
    devAlertSequence.set(line.id, sequence);

    const defaults = defaultDevAlertText(line.code, kind);
    const alert: DevLineAlert = {
      id: `dev:${line.id}:${kind}:${sequence}`,
      lineId: line.id,
      kind,
      title: title?.trim() || defaults.title,
      body: body?.trim() || defaults.body,
    };
    devLineAlerts.set(line.id, alert);

    return { id: alert.id, lineId: alert.lineId, code: line.code };

  },

  async clearDevTestAlert(lineCode: string): Promise<void> {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Not available in production');
    }

    const line = await prisma.transitLine.findFirst({
      where: { code: lineCode },
      select: { id: true },
    });
    if (line) devLineAlerts.delete(line.id);
  },
};
