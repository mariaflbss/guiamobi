import { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { notificationsService } from './notifications.service';
import { lineNoticesQuerySchema, replaceSubscriptionsBodySchema } from './notifications.schema';

const deviceBodySchema = z.object({
  expoPushToken: z.string().min(1),
  platform: z.enum(['android', 'ios', 'web']).default('android'),
});

const devAlertBodySchema = z.object({
  lineId: z.string().trim().min(1),
  kind: z.enum(['change', 'detour', 'interruption']),
  title: z.string().trim().max(120).optional(),
  body: z.string().trim().max(500).optional(),
}).strict();

function userId(request: FastifyRequest): string {
  return (request.user as { sub: string }).sub;
}

export const notificationsController = {
  async getSubscriptions(request: FastifyRequest, reply: FastifyReply) {
    return reply.status(200).send(await notificationsService.getSubscriptions(userId(request)));
  },

  async replaceSubscriptions(request: FastifyRequest, reply: FastifyReply) {
    const body = replaceSubscriptionsBodySchema.parse(request.body);
    return reply.status(200).send(await notificationsService.replaceSubscriptions(userId(request), body.enabled, body.lineIds));
  },

  async lineNotices(request: FastifyRequest, reply: FastifyReply) {
    const { lineIds } = lineNoticesQuerySchema.parse(request.query);
    let ids = lineIds;
    if (!ids) {
      const state = await notificationsService.getSubscriptions(userId(request));
      ids = state.enabled ? state.lines.map((line) => line.lineId) : [];
    }
    return reply.status(200).send({ notices: await notificationsService.getLineNotices(ids) });
  },

  async registerDevice(request: FastifyRequest, reply: FastifyReply) {
    const body = deviceBodySchema.parse(request.body);
    await notificationsService.registerDevice(userId(request), body.expoPushToken, body.platform);
    return reply.status(204).send();
  },

  async unregisterDevice(request: FastifyRequest, reply: FastifyReply) {
    const body = deviceBodySchema.pick({ expoPushToken: true }).parse(request.body);
    await notificationsService.unregisterDevice(userId(request), body.expoPushToken);
    return reply.status(204).send();
  },

  async createDevTestAlert(request: FastifyRequest, reply: FastifyReply) {
    if (process.env.NODE_ENV === 'production') return reply.status(404).send();
    const body = devAlertBodySchema.parse(request.body);
    const result = await notificationsService.createDevTestAlert(body.lineId, body.kind, body.title, body.body);
    // A criação do evento dispara imediatamente o mesmo ciclo de push usado
    // pelo worker periódico, permitindo validar a entrega fora do app sem
    // depender de esperar o próximo intervalo de 60 s.
    void notificationsService.checkServiceAlerts().catch(() => undefined);
    return reply.status(201).send(result);
  },

  async clearDevTestAlert(request: FastifyRequest, reply: FastifyReply) {
    if (process.env.NODE_ENV === 'production') return reply.status(404).send();
    const query = z.object({ lineCode: z.string().trim().min(1) }).parse(request.query);
    await notificationsService.clearDevTestAlert(query.lineCode);
    return reply.status(204).send();
  },
};
