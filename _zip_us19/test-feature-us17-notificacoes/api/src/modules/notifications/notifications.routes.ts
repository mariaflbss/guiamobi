import { FastifyInstance } from 'fastify';
import { authGuard } from '../../middleware/auth';
import { notificationsController } from './notifications.controller';

export async function notificationsRoutes(app: FastifyInstance) {
  app.get('/notifications/subscriptions', { preHandler: authGuard }, notificationsController.getSubscriptions);
  app.put('/notifications/subscriptions', { preHandler: authGuard }, notificationsController.replaceSubscriptions);
  app.get('/notifications/line-notices', { preHandler: authGuard }, notificationsController.lineNotices);
  app.post('/notifications/devices', { preHandler: authGuard }, notificationsController.registerDevice);
  app.delete('/notifications/devices', { preHandler: authGuard }, notificationsController.unregisterDevice);

  // Teste determinístico do fluxo US17, somente fora de produção.
  if (process.env.NODE_ENV !== 'production') {
    // Rota exclusiva para teste local. Não existe em produção. A autenticação
    // é a mesma usada pelo restante da US17; o aplicativo envia a sessão automaticamente.
    app.post('/notifications/dev/alert', { preHandler: authGuard }, notificationsController.createDevTestAlert);
    app.delete('/notifications/dev/alert', { preHandler: authGuard }, notificationsController.clearDevTestAlert);
  }
}
