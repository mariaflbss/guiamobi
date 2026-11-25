# US17 — Notificações sobre alterações nas linhas

## Como funciona

1. O usuário acompanha linhas (botão de sino em **Detalhes da linha** ou **Notificações > Adicionar linha**).
2. A chave geral, as linhas e os avisos recebidos ficam no SQLite do aparelho, por usuário (migração 7).
3. O app consulta `GET /notifications/line-notices` para as linhas acompanhadas: a cada 60 s com o app aberto em **qualquer tela** (inclusive durante a viagem), ao voltar ao app, ao recuperar a internet e, com o app fechado, por tarefa em segundo plano (melhor esforço, decidida pelo sistema, ~15 min).
4. Cada aviso novo (chave `linha:id:hash do texto`) é gravado e notificado uma única vez: faixa dentro do app (com voz/vibração conforme US08) se o app está aberto; notificação do sistema se está fechado/em segundo plano. Na tela de Notificações, tocar em um cartão lê o aviso completo por voz.
5. A cópia na conta (`PUT/GET /notifications/subscriptions`) é sincronizada em silêncio; o estado local sempre vence.

Tipos: **interrupção** (situação UNAVAILABLE, alerta NO_SERVICE ou texto "interrompida/suspensa"), **desvio** (alerta DETOUR ou texto "desvio") e **alteração** (atraso e demais alertas).

## Critérios de aceitação

| Critério | Onde |
|---|---|
| Ativar/cancelar | Chave em Notificações; seguir/parar em Detalhes da linha |
| Manter estado ao sair/voltar | SQLite (`notification_preferences`, `line_subscriptions`) |
| Adicionar/remover linhas | `NotificationsScreen`, `RouteDetailScreen` |
| Persistir inscrições | SQLite + cópia na API (`line_subscriptions`) |
| Alterações, desvios, interrupções | `notifications.service.ts` (API), `LineNoticeKind` |
| Durante e fora da navegação | `NotificationsProvider` + `backgroundTask.ts` |
| Sem mensagens técnicas | `expo-notifications` só é carregado fora do Expo Go/web; nenhuma API de push token é usada; `/notifications/*` não gera log de erro |
| Falha de API silenciosa | `checkLineNotices` / `syncSubscriptions` nunca lançam; sync fica pendente |
| Sem quebrar o resto | US16 (cache offline) intocada; só edições aditivas |

## Limitações (infraestrutura externa)

- O push remoto depende de um token de push válido e da infraestrutura de entrega configurada. O backend usa Expo Push Service para encaminhar a notificação ao Android/iOS.
- **Expo Go** pode não fornecer o token remoto necessário para validar o push do Android. Essa validação deve ser feita em development build/app nativo.
- Sem feed GTFS-Realtime configurado e sem `TransitLineStatus`, não há avisos operacionais reais. O backend não inventa eventos de produção.
- Para validação determinística em desenvolvimento, use as rotas protegidas `/notifications/dev/alert` descritas em `docs/US17.md`.

## Teste funcional da Task 1 — alterações, desvios e interrupções

A aplicação não utiliza botões de simulação na tela de Notificações. Os avisos devem vir das fontes operacionais reais disponíveis no backend: situação operacional da linha e/ou Service Alerts do GTFS-Realtime.

Quando chega um aviso novo para uma linha acompanhada, ele é gravado no histórico local uma única vez. O histórico mantém no máximo 10 avisos no total, somando todas as linhas acompanhadas, sempre do mais recente para o mais antigo.

A entrega push fora do aplicativo é feita pelo backend para os dispositivos cadastrados do usuário, somente quando as notificações estão ativas e a linha está acompanhada.

O botão **Verificar avisos agora** permanece apenas como consulta manual da fonte real, sem criar cenário fictício.

## Para rodar

```bash
cd api && npx prisma migrate deploy && npx prisma generate
cd mobile && npm install   # novas deps: expo-notifications, expo-constants, expo-task-manager, expo-background-task
```
