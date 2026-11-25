# US17 — Push real no Android

O GuiaMobi usa `expo-notifications` + Expo Push Service para as notificações remotas. O backend registra o `ExpoPushToken` do aparelho, verifica eventos das linhas acompanhadas e envia a notificação para o sistema Android.

## Teste

1. Instale uma build nativa do GuiaMobi. Push remoto não funciona no Expo Go Android a partir do SDK 53; para testar push use uma development build/release build.
2. Ative as notificações e acompanhe uma linha. O app registra o token no backend.
3. Um evento novo da linha deve chegar como notificação do sistema. Tocar na notificação abre a tela de Notificações.

A rota de desenvolvimento `/notifications/dev/alert` continua disponível apenas fora de produção e usa autenticação. Ela serve para validar a entrega do push sem criar controles extras na interface. O mesmo evento também passa pela deduplicação de `notification_deliveries`, então tocar em “Verificar avisos agora” não fabrica novos alertas.

## Render gratuito

O `server.ts` verifica eventos periodicamente enquanto a API está em execução. No plano gratuito do Render, um Web Service pode entrar em sleep após 15 minutos sem tráfego de entrada. Para manter push remoto contínuo usando o plano gratuito, é necessário manter o serviço acordado com um monitor externo de HTTP ou usar um plano sem sleep.


## POI durante a simulação

A consulta de POIs usa cache por célula e retentativas curtas. Falhas transitórias do Overpass não interrompem a viagem; o app preserva o último resultado válido e tenta novamente.


## POI / Overpass

A API usa `https://ovp.dresel.systems/api-sa/interpreter` como principal e mantém espelhos globais como fallback. Se o `.env` local já definir `OVERPASS_URL`/`OVERPASS_FALLBACK_URLS`, essas variáveis têm prioridade sobre os defaults; atualize-as para os valores do `.env.example` ao testar POIs.
