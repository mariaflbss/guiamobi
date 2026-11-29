import { PoiCategory, PoiItem } from '../services/api/poiService';
import { Coordinates } from '../types/location';
import { distanceMeters } from './geo';

/** Raio em metros para considerar um POI próximo do usuário. */
export const POI_PROXIMITY_METERS = 80;

/** Raio em metros para exibir POIs no mapa. */
export const POI_MAP_PROXIMITY_METERS = 200;

/** Folga para considerar que o usuário ainda está dentro da área do POI. */
export const POI_EXIT_HYSTERESIS_METERS = 15;

/** Categorias de POI usadas pelo GuiaMobi. */
export const POI_CATEGORY_PRIORITY: readonly PoiCategory[] = [
  'hospital',
  'clinic',
  'pharmacy',
  'dentist',
  'bank',
  'square',
];

export function isSupportedPoiCategory(
  category: string,
): category is PoiCategory {
  return (POI_CATEGORY_PRIORITY as readonly string[]).includes(category);
}

/** Retorna os POIs suportados dentro do raio, do mais próximo ao mais distante. */
export function poisWithinRadius(
  position: Coordinates,
  pois: PoiItem[],
  radius = POI_PROXIMITY_METERS,
): PoiItem[] {
  return pois
    .filter((poi) => isSupportedPoiCategory(poi.category))
    .map((poi) => ({
      poi,
      distance: distanceMeters(position, poi),
    }))
    .filter(({ distance }) => distance <= radius)
    .sort((a, b) => a.distance - b.distance)
    .map(({ poi }) => poi);
}

export interface PoiProximityResult {
  /** POIs atualmente dentro da área. */
  inside: Map<string, PoiItem>;

  /** POIs que entraram na área nesta atualização. */
  announces: PoiItem[];
}

/**
 * Detecta entrada e saída da área de proximidade.
 *
 * Um POI não é anunciado novamente enquanto o usuário permanecer
 * dentro da área. Depois de sair da área + folga e entrar novamente,
 * ele pode ser anunciado outra vez.
 */
export function updatePoiProximity(
  position: Coordinates,
  pois: PoiItem[],
  previousInside: Map<string, PoiItem>,
): PoiProximityResult {
  const candidates = new Map<string, PoiItem>();

  for (const poi of pois) {
    if (isSupportedPoiCategory(poi.category)) {
      candidates.set(poi.id, poi);
    }
  }

  // Mantém os POIs anteriormente detectados enquanto ainda estiverem
  // dentro da área, mesmo que a consulta espacial mude.
  for (const [id, poi] of previousInside) {
    if (!candidates.has(id)) {
      candidates.set(id, poi);
    }
  }

  const inside = new Map<string, PoiItem>();
  const entered: { poi: PoiItem; distance: number }[] = [];

  for (const poi of candidates.values()) {
    const distance = distanceMeters(position, poi);
    const wasInside = previousInside.has(poi.id);

    const isInside =
      distance <= POI_PROXIMITY_METERS ||
      (wasInside &&
        distance <= POI_PROXIMITY_METERS + POI_EXIT_HYSTERESIS_METERS);

    if (!isInside) continue;

    inside.set(poi.id, poi);

    if (!wasInside) {
      entered.push({ poi, distance });
    }
  }

  entered.sort((a, b) => a.distance - b.distance);

  return {
    inside,
    announces: entered.map(({ poi }) => poi),
  };
}

/**
 * Expande abreviações comuns antes do texto chegar ao TTS.
 */
export function normalizeSpeechPlaceName(value: string): string {
  const replacements: Array<[RegExp, string]> = [
    [/(^|[\s,])Pça\.?(?=\s)/gi, '$1Praça'],
    [/(^|[\s,])Pç\.?(?=\s)/gi, '$1Praça'],
    [/(^|[\s,])R\.?(?=\s)/gi, '$1Rua'],
    [/(^|[\s,])Av\.?(?=\s)/gi, '$1Avenida'],
    [/(^|[\s,])Rod\.?(?=\s)/gi, '$1Rodovia'],
    [/(^|[\s,])Al\.?(?=\s)/gi, '$1Alameda'],
    [/(^|[\s,])Tv\.?(?=\s)/gi, '$1Travessa'],
    [/(^|[\s,])Estr\.?(?=\s)/gi, '$1Estrada'],
  ];

  return replacements
    .reduce(
      (text, [pattern, replacement]) =>
        text.replace(pattern, replacement),
      value,
    )
    .replace(/\s+/g, ' ')
    .trim();
}

const stripAccents = (value: string) =>
  value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Evita falar "Hospital Hospital..." quando o nome já contém a categoria. */
export function nameMentionsCategory(
  name: string,
  categoryLabel: string,
): boolean {
  return stripAccents(name).includes(stripAccents(categoryLabel));
}
