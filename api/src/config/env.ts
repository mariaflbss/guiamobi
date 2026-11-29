import { z } from 'zod';

/**
 * Validação das variáveis de ambiente utilizando Zod.
 * Garante que a API não suba com configurações inválidas ou ausentes.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(3333),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL é obrigatória'),
  JWT_SECRET: z.string().min(8, 'JWT_SECRET deve ter pelo menos 8 caracteres'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('30d'),
  JWT_RESET_EXPIRES_IN: z.string().default('30m'),
  CORS_ORIGIN: z.string().default('*'),

  // Brevo é o provedor principal da recuperação de senha.
  // SMTP permanece disponível como fallback para ambientes antigos.
  BREVO_API_KEY: z.string().optional().default(''),
  BREVO_API_URL: z.string().optional().default('https://api.brevo.com'),
  BREVO_SENDER_EMAIL: z.string().optional().default(''),
  BREVO_SENDER_NAME: z.string().optional().default('GuiaMobi Acessível'),
  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().optional().default(587),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  SMTP_FROM: z.string().optional().default('GuiaMobi Acessível <no-reply@guiamobi.com>'),
  APP_RESET_PASSWORD_URL: z.string().optional().default('guiamobi://redefinir-senha'),

  // Busca de endereços (Nominatim/OpenStreetMap). A política de uso exige um
  // User-Agent que identifique a aplicação e um contato; para uso intenso,
  // troque a URL por uma instância própria ou por um provedor comercial.
  GEOCODING_BASE_URL: z.string().optional().default('https://nominatim.openstreetmap.org'),
  GEOCODING_CONTACT: z.string().optional().default('guiamobiacessivel@gmail.com'),
  OVERPASS_URL: z.string().optional().default('https://overpass-api.de/api/interpreter'),
  OVERPASS_FALLBACK_URLS: z
    .string()
    .optional()
    .default(
      'https://ovp.dresel.systems/api-sa/interpreter,https://overpass.private.coffee/api/interpreter,https://lz4.overpass-api.de/api/interpreter,https://z.overpass-api.de/api/interpreter,https://maps.mail.ru/osm/tools/overpass/api/interpreter,https://overpass-api.de/api/interpreter',
    ),
  TRANSIT_DATA_SOURCE: z.string().optional().default('seed'),
  ALLOW_DEMO_TRANSIT_DATA: z
    .string()
    .optional()
    .default('false')
    .transform((value) => value === 'true'),
  TRANSIT_PROVIDER: z.enum(['auto', 'otp', 'gtfs', 'dev']).optional().default('auto'),
  MOCK_TRANSIT_SCENARIO: z.string().optional().default('normal'),
  GOOGLE_TTS_API_KEY: z.string().optional().default(''),
  OTP_URL: z.string().optional().default(''),
  GTFS_REALTIME_TRIP_UPDATES_URL: z.string().optional().default(''),
  GTFS_REALTIME_VEHICLE_POSITIONS_URL: z.string().optional().default(''),
  GTFS_REALTIME_SERVICE_ALERTS_URL: z.string().optional().default(''),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Erro na validação das variáveis de ambiente:');
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
