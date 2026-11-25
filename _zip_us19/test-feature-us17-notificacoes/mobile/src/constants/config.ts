/**
 * ConfiguraÃ§Ãµes globais do aplicativo.
 */

// EXPO_PUBLIC_API_URL Ã© lida em tempo de build pelo Expo (variÃ¡veis com
// prefixo EXPO_PUBLIC_ ficam disponÃ­veis no bundle do app).
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3333';

// Mapa (US09). O mapa online usa react-native-maps no Expo Go. Esta URL
// continua sendo usada somente pelo download dos tiles OSM que compÃµem o
// cache local do mapa offline, respeitando a polÃ­tica de uso do servidor.
export const MAP_REFERER_URL = process.env.EXPO_PUBLIC_MAP_REFERER_URL || 'https://guiamobi.app/';

// Acompanhamento da viagem: usa o GPS real por padrÃ£o. A simulaÃ§Ã£o (US13/US14) existe
// apenas para demonstraÃ§Ã£o/teste e sÃ³ roda quando esta variÃ¡vel Ã© "true" no build
// (EXPO_PUBLIC_TRACKING_SIMULATION=true) ou quando a tela recebe o parÃ¢metro `simulation`.
export const TRACKING_SIMULATION_ENABLED = true;

// Regras de negÃ³cio (US07)
export const MAX_HISTORY_ITEMS = 10;

// Chaves usadas no SecureStore (US01 - armazenamento seguro da sessÃ£o)
export const SECURE_STORE_KEYS = {
  ACCESS_TOKEN: 'guiamobi.accessToken',
  REFRESH_TOKEN: 'guiamobi.refreshToken',
  USER: 'guiamobi.user',
  PUSH_TOKEN: 'guiamobi.pushToken',
} as const;

/** Marca, por usuÃ¡rio, que o tutorial do primeiro acesso ainda nÃ£o foi concluÃ­do. */
export const tutorialPendingKey = (userId: string) => `guiamobi.tutorialPending.${userId}`;

// PreferÃªncias de acessibilidade (US08) e idioma. SecureStore Ã© usado por
// simplicidade (jÃ¡ faz parte do conjunto de bibliotecas); nÃ£o hÃ¡ dado sensÃ­vel.
export const SETTINGS_STORAGE_KEY = 'guiamobi.settings';
export const LANGUAGE_STORAGE_KEY = 'guiamobi.language';

// Registro (local, por usuÃ¡rio) de que a PolÃ­tica de Privacidade foi aceita
// no cadastro (US02). Guardamos a data/hora para eventual auditoria; o texto
// aceito Ã© o mesmo exibido em Ajuda > "PolÃ­tica de Privacidade e Termos de Uso".
export const privacyConsentKey = (userId: string) => `guiamobi.privacyConsentAcceptedAt.${userId}`;

// Canais de contato exibidos na tela Ajuda. Configure em mobile/.env; enquanto
// estiverem vazios, a tela informa que o contato ainda nÃ£o foi configurado
// (nÃ£o inventamos e-mail nem telefone).
export const SUPPORT_EMAIL = process.env.EXPO_PUBLIC_SUPPORT_EMAIL || 'guiamobiacessivel@gmail.com';
export const SUPPORT_PHONE = process.env.EXPO_PUBLIC_SUPPORT_PHONE ?? '';

