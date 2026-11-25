import { httpClient } from './httpClient';
import { LineSubscription, RemoteLineNotice } from '../../types/notifications';

/**
 * Cliente da API de notificações (US17). Todas as chamadas são usadas de
 * forma silenciosa pelo app: o estado local é a fonte da verdade e uma falha
 * aqui nunca é mostrada ao usuário.
 */
export const notificationsApiService = {
  async getSubscriptions(): Promise<{ enabled: boolean; lines: LineSubscription[] }> {
    return httpClient<{ enabled: boolean; lines: LineSubscription[] }>('/notifications/subscriptions', {
      authenticated: true,
    });
  },

  /** Substitui, na conta, o estado enviado pelo aparelho (idempotente). */
  async replaceSubscriptions(enabled: boolean, lineIds: string[]): Promise<void> {
    await httpClient('/notifications/subscriptions', {
      method: 'PUT',
      body: { enabled, lineIds },
      authenticated: true,
    });
  },

  /** Avisos em vigor (alteração, desvio, interrupção) das linhas informadas. */
  /** Evento determinístico de desenvolvimento para demonstrar a US17.
   * Usa o mesmo lineId das inscrições e a sessão autenticada do usuário.
   * Não existe em produção e entra no mesmo fluxo de consulta dos avisos operacionais.
   */
  async createDevTestAlert(
    lineId: string,
    kind: 'change' | 'detour' | 'interruption',
  ): Promise<void> {
    await httpClient('/notifications/dev/alert', {
      method: 'POST',
      body: { lineId, kind },
      // O httpClient usa automaticamente a sessão do usuário. Não há token
      // para preencher manualmente e a rota de desenvolvimento continua
      // protegida pela autenticação normal.
      authenticated: true,
    });
  },

  async getLineNotices(lineIds: string[]): Promise<RemoteLineNotice[]> {
    if (lineIds.length === 0) return [];
    const params = new URLSearchParams({ lineIds: lineIds.join(',') });
    const { notices } = await httpClient<{ notices: RemoteLineNotice[] }>(
      `/notifications/line-notices?${params.toString()}`,
      { authenticated: true }
    );
    return notices;
  },

  async registerDevice(expoPushToken: string, platform: 'android' | 'ios' | 'web'): Promise<void> {
    await httpClient('/notifications/devices', {
      method: 'POST',
      body: { expoPushToken, platform },
      authenticated: true,
    });
  },

  async unregisterDevice(expoPushToken: string): Promise<void> {
    await httpClient('/notifications/devices', {
      method: 'DELETE',
      body: { expoPushToken },
      authenticated: true,
    });
  },
};
