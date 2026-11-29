import { env } from '../../config/env';
import { AppError } from '../../middleware/errorHandler';
import { PoiCategory } from './poi.schema';

export interface PoiItem {
  id: string;
  category: PoiCategory;
  name: string | null;
  latitude: number;
  longitude: number;
}

/**
 * Pontos de referÃƒÂªncia reais (hospitais, bancos, praÃƒÂ§as, farmÃƒÂ¡cias, escolas)
 * ao redor de um ponto, vindos do OpenStreetMap via Overpass API - uma fonte
 * pÃƒÂºblica e gratuita, consultada sÃƒÂ³ pelo backend (o app nunca fala com ela).
 *
 * Boas prÃƒÂ¡ticas da Overpass (https://wiki.openstreetmap.org/wiki/Overpass_API):
 * User-Agent identificado, raio pequeno (mÃƒÂ¡x. 1 km), timeout curto, consultas
 * em sÃƒÂ©rie (uma por vez) e cache - a mesma regiÃƒÂ£o nÃƒÂ£o ÃƒÂ© consultada de novo
 * durante o TTL. NÃƒÂ£o hÃƒÂ¡ lista fixa: se o OSM nÃƒÂ£o tem POI ali, o retorno ÃƒÂ©
 * vazio. Cobertura depende do mapeamento voluntÃƒÂ¡rio do OSM em SJC.
 */

const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX_ENTRIES = 300;
const REQUEST_TIMEOUT_MS = 12000;
const MIN_INTERVAL_MS = 300;

const cache = new Map<string, { expiresAt: number; items: PoiItem[] }>();
let queue: Promise<unknown> = Promise.resolve();
let lastRequestAt = 0;

const OSM_FILTERS: Record<PoiCategory, string> = {
  hospital: '["amenity"="hospital"]',
  clinic: '["amenity"="clinic"]',
  bank: '["amenity"="bank"]',
  atm: '["amenity"="atm"]',
  square: '["place"="square"]',
  pharmacy: '["amenity"="pharmacy"]',
  dentist: '["amenity"="dentist"]',
};

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const wait = lastRequestAt + MIN_INTERVAL_MS - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    lastRequestAt = Date.now();
    return task();
  });
  queue = run.catch(() => undefined);
  return run;
}

interface OverpassElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

/** PraÃƒÂ§a no OSM: place=square, ou parque/praÃƒÂ§a nomeado como "PraÃƒÂ§a ...". */
function isSquare(tags: Record<string, string>): boolean {
  if (tags.place === 'square') return true;
  return (tags.leisure === 'park' || tags.leisure === 'garden') && /^pra[ÃƒÂ§c]a\b/i.test(tags.name ?? '');
}

function categoryOf(tags: Record<string, string> | undefined, wanted: PoiCategory[]): PoiCategory | null {
  if (!tags) return null;
  for (const category of wanted) {
    if (category === 'hospital' && tags.amenity === 'hospital') return category;
    if (category === 'clinic' && tags.amenity === 'clinic') return category;
    if (category === 'bank' && tags.amenity === 'bank') return category;
    if (category === 'atm' && tags.amenity === 'atm') return category;
    if (category === 'square' && isSquare(tags)) return category;
    if (category === 'pharmacy' && tags.amenity === 'pharmacy') return category;
    if (category === 'dentist' && tags.amenity === 'dentist') return category;
  }
  return null;
}

export function buildOverpassQuery(lat: number, lng: number, radius: number, categories: PoiCategory[]): string {
  // Uma ÃƒÂºnica busca agrupada ÃƒÂ© bem mais leve que vÃƒÂ¡rias consultas separadas.
  const around = `(around:${radius},${lat},${lng})`;
  const amenities = categories
    .map((category) => OSM_FILTERS[category].match(/"amenity"="([^"]+)"/)?.[1])
    .filter((value): value is string => Boolean(value));
  const clauses: string[] = [];

  if (amenities.length > 0) clauses.push(`nwr["amenity"~"^(${amenities.join('|')})$"]${around};`);
  if (categories.includes('square')) {
    clauses.push(`nwr["place"="square"]${around};`);
    clauses.push(`nwr["leisure"~"^(park|garden)$"]["name"~"^Pra[ÃƒÂ§c]a",i]${around};`);
  }

  return `[out:json][timeout:6];(${clauses.join('')});out center 150;`;
}

export const poiService = {
  async nearby(lat: number, lng: number, radius: number, categories: PoiCategory[]): Promise<PoiItem[]> {
    if (categories.length === 0) return [];

    // Arredonda a ~11 m para reduzir erros de cobertura na borda do raio de 1 km
    const key = `${lat.toFixed(4)},${lng.toFixed(4)},${radius},${[...categories].sort().join('|')}`;
    const cached = cache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.items;

    const query = buildOverpassQuery(lat, lng, radius, categories);
    const contact = env.GEOCODING_CONTACT || 'contato-nao-configurado';

    const requestStartedAt = Date.now();
    console.info(`[POI] iniciando consulta ${key}.`);
    const queueStartedAt = Date.now();
    const endpoints = Array.from(new Set([
      'https://ovp.dresel.systems/api-sa/interpreter',
      env.OVERPASS_URL,
      ...env.OVERPASS_FALLBACK_URLS
        .split(',')
        .map((url) => url.trim())
        .filter(Boolean),
      'https://overpass.private.coffee/api/interpreter',
      'https://lz4.overpass-api.de/api/interpreter',
      'https://z.overpass-api.de/api/interpreter',
      'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
      'https://overpass-api.de/api/interpreter',
    ]));

    const elements = await enqueue(async () => {
      console.info(`[POI] ${key} entrou na execuÃƒÂ§ÃƒÂ£o apÃƒÂ³s ${Date.now() - queueStartedAt}ms.`);

      const queryEndpoint = async (endpoint: string): Promise<OverpassElement[]> => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
        try {
          const response = await fetch(endpoint, {
            method: 'POST',
            headers: {
              'User-Agent': `GuiaMobiAcessivel/1.0 (${contact})`,
              Accept: 'application/json',
              'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
            },
            body: `data=${encodeURIComponent(query)}`,
            signal: controller.signal,
          });
          if (!response.ok) throw new Error(`overpass status ${response.status}`);
          const body = (await response.json()) as { elements?: OverpassElement[] };
          const result = body.elements ?? [];
          return result;
        } finally {
          clearTimeout(timer);
        }
      };

      let lastError: unknown = null;
      // Dois espelhos por vez evitam a fila de dezenas de consultas antigas
      // quando a simulaÃƒÂ§ÃƒÂ£o atravessa vÃƒÂ¡rias cÃƒÂ©lulas rapidamente. O primeiro
      // espelho que retornar elementos vence.
      for (let index = 0; index < endpoints.length; index += 2) {
        const batch = endpoints.slice(index, index + 2);
        const settled = await Promise.allSettled(
          batch.map((endpoint) => queryEndpoint(endpoint)),
        );

        const successfulResults = settled.filter(
          (result): result is PromiseFulfilledResult<OverpassElement[]> =>
            result.status === 'fulfilled',
        );

        const successWithElements = successfulResults.find(
          (result) => result.value.length > 0,
        );

        if (successWithElements) {
          console.info(
            `[POI] ${key} respondeu com ${successWithElements.value.length} elemento(s).`,
          );
          return successWithElements.value;
        }

        if (successfulResults.length > 0) {
          console.warn(
            `[POI] ${key} teve respostas válidas, mas vazias; tentando os próximos espelhos.`,
          );
        }

        for (const result of settled) {
          if (result.status === 'rejected') {
            lastError = result.reason;
          }
        }

        for (const endpoint of batch) {
          console.warn(
            `[POI] sem elementos utilizáveis em ${endpoint} para ${key}; tentando os próximos espelhos.`,
          );
        }
      }

      throw lastError instanceof Error ? lastError : new Error('nenhum endpoint Overpass respondeu');
    }).catch((error) => {
      // Falha transitÃƒÂ³ria nÃƒÂ£o derruba a rota: o hook preserva o ÃƒÂºltimo cache
      // e tenta novamente em seguida.
      console.error('Falha na consulta de pontos de referÃƒÂªncia:', error);
      return [] as OverpassElement[];
    });

    const items: PoiItem[] = [];
    for (const element of elements) {
      const latitude = element.lat ?? element.center?.lat;
      const longitude = element.lon ?? element.center?.lon;
      const category = categoryOf(element.tags, categories);
      if (latitude === undefined || longitude === undefined || !category) continue;

      items.push({
        id: `${element.type}:${element.id}`,
        category,
        name: element.tags?.name ?? null,
        latitude,
        longitude,
      });
    }

    if (cache.size >= CACHE_MAX_ENTRIES) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    if (items.length > 0) {
      cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, items });
    }
    console.info(`[POI] consulta ${key} concluÃƒÂ­da em ${Date.now() - requestStartedAt}ms (${items.length} item(ns)).`);

    return items;
  },
};
