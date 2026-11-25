import { PoiCategory, PoiItem } from '../services/api/poiService';
import { Coordinates } from '../types/location';
import { distanceMeters } from './geo';

/** Raio (m) em torno da posiÃ§Ã£o REAL do usuÃ¡rio para considerar um POI prÃ³ximo (US09). */
export const POI_PROXIMITY_METERS = 150;

/** Raio de exibição dos POIs no mapa. A voz usa POI_PROXIMITY_METERS. */
export const POI_MAP_PROXIMITY_METERS = 500;

/**
 * Folga (m) para considerar que o usuÃ¡rio SAIU da Ã¡rea de um POI. Sem ela, a oscilaÃ§Ã£o
 * natural do GPS na borda dos 50 m repetiria o mesmo anÃºncio vÃ¡rias vezes. A entrada
 * continua exigindo no mÃ¡ximo POI_PROXIMITY_METERS.
 */
export const POI_EXIT_HYSTERESIS_METERS = 15;

/** Categorias de POI aceitas, da maior para a menor prioridade de anÃºncio. */
export const POI_CATEGORY_PRIORITY: readonly PoiCategory[] = ['hospital', 'pharmacy', 'bank', 'square'];

export function isSupportedPoiCategory(category: string): category is PoiCategory {
  return (POI_CATEGORY_PRIORITY as readonly string[]).includes(category);
}

/** POIs de categorias aceitas a no mÃ¡ximo `radius` metros da posiÃ§Ã£o, do mais prÃ³ximo ao mais distante. */
export function poisWithinRadius(position: Coordinates, pois: PoiItem[], radius = POI_PROXIMITY_METERS): PoiItem[] {
  return pois
    .filter((poi) => isSupportedPoiCategory(poi.category))
    .map((poi) => ({ poi, distance: distanceMeters(position, poi) }))
    .filter(({ distance }) => distance <= radius)
    .sort((a, b) => a.distance - b.distance)
    .map(({ poi }) => poi);
}

/** Escolhe UM POI: maior prioridade de categoria (hospital > farmÃ¡cia > banco > praÃ§a); empate = o mais prÃ³ximo. */
function pickByPriority(entries: { poi: PoiItem; distance: number }[]): PoiItem | null {
  let best: { poi: PoiItem; distance: number } | null = null;
  for (const entry of entries) {
    if (!best) {
      best = entry;
      continue;
    }
    const rank = POI_CATEGORY_PRIORITY.indexOf(entry.poi.category);
    const bestRank = POI_CATEGORY_PRIORITY.indexOf(best.poi.category);
    if (rank < bestRank || (rank === bestRank && entry.distance < best.distance)) best = entry;
  }
  return best?.poi ?? null;
}

export interface PoiProximityResult {
  /** POIs atualmente dentro da Ã¡rea. Deve ser passado de volta na prÃ³xima atualizaÃ§Ã£o de posiÃ§Ã£o. */
  inside: Map<string, PoiItem>;
  /** Ãšnico POI a anunciar agora (ou null). */
  announce: PoiItem | null;
}

/**
 * Detecta ENTRADAS na Ã¡rea de 50 m e decide o que anunciar. Usa somente a posiÃ§Ã£o do
 * usuÃ¡rio - nunca a prÃ³xima parada.
 *
 * - SÃ³ POIs que ENTRARAM na Ã¡rea nesta atualizaÃ§Ã£o sÃ£o candidatos; quem jÃ¡ estava dentro
 *   nÃ£o Ã© anunciado de novo enquanto o usuÃ¡rio continuar na Ã¡rea.
 * - Se vÃ¡rios entrarem juntos, sÃ³ um Ã© anunciado (por prioridade) e os demais ficam
 *   marcados como "dentro", entÃ£o nÃ£o sÃ£o anunciados em sequÃªncia depois.
 * - Quando o usuÃ¡rio sai da Ã¡rea (> raio + folga), o POI Ã© esquecido e pode ser anunciado
 *   novamente em uma nova entrada.
 */
export function updatePoiProximity(
  position: Coordinates,
  pois: PoiItem[],
  previousInside: Map<string, PoiItem>,
): PoiProximityResult {
  // POIs que jÃ¡ estavam dentro continuam avaliados mesmo que a lista tenha sido trocada
  // (ao mudar de cÃ©lula de consulta), usando as coordenadas guardadas.
  const candidates = new Map<string, PoiItem>();
  for (const poi of pois) if (isSupportedPoiCategory(poi.category)) candidates.set(poi.id, poi);
  for (const [id, poi] of previousInside) if (!candidates.has(id)) candidates.set(id, poi);

  const inside = new Map<string, PoiItem>();
  const entered: { poi: PoiItem; distance: number }[] = [];
  for (const poi of candidates.values()) {
    const distance = distanceMeters(position, poi);
    const wasInside = previousInside.has(poi.id);
    const isInside = distance <= POI_PROXIMITY_METERS || (wasInside && distance <= POI_PROXIMITY_METERS + POI_EXIT_HYSTERESIS_METERS);
    if (!isInside) continue;
    inside.set(poi.id, poi);
    if (!wasInside) entered.push({ poi, distance });
  }

  return { inside, announce: pickByPriority(entered) };
}

const stripAccents = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** O nome jÃ¡ cita a categoria (ex.: "Hospital Municipal")? Evita falar "Hospital Hospital Municipal". */
export function nameMentionsCategory(name: string, categoryLabel: string): boolean {
  return stripAccents(name).includes(stripAccents(categoryLabel));
}



