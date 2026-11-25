import 'dotenv/config';
import { buildApp } from './app';
import { env } from './config/env';
import { notificationsService } from './modules/notifications/notifications.service';

const app = buildApp();

app
  .listen({ port: env.PORT, host: '0.0.0.0' })
  .then(() => {
    console.log(`API do GuiaMobi rodando em http://localhost:${env.PORT}`);

    // US17: consulta as fontes reais e envia push para usuários inscritos.
    void notificationsService.checkServiceAlerts().catch(() => undefined);
    setInterval(() => {
      void notificationsService.checkServiceAlerts().catch(() => undefined);
    }, 30_000);
  })
  .catch((error) => {
    app.log.error(error);
    process.exit(1);
  });
