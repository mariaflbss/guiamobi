import { PoiCategory, PoiItem } from '../services/api/poiService';
import { Coordinates } from '../types/location';
import { distanceMeters } from './geo';

/** Raio (m) em torno da posição REAL do usuário para considerar um POI próximo (US09). */
export const POI_PROXIMITY_METERS = 70;

/** Raio (m) usado para exibir POIs no mapa ao redor da posição atual do usuário. */
export const POI_MAP_PROXIMITY_METERS = 300;

/**
 * Folga (m) para considerar que o usuário SAIU da área de um POI.
 * A entrada continua exigindo no máximo POI_PROXIMITY_METERS.
 */
export const POI_EXIT_HYSTERESIS_METERS = 15;

/** Categorias de POI essenciais usadas pelo GuiaMobi. */
export const POI_CATEGORY_PRIORITY: readonly PoiCategory[] = [
  'hospital',
  'pharmacy',
  'bank',
  'square',
];

export function isSupportedPoiCategory(category: string): category is PoiCategory {
  return (POI_CATEGORY_PRIORITY as readonly string[]).includes(category);
}

/** POIs das categorias aceitas dentro do raio informado, do mais próximo ao mais distante. */
export function poisWithinRadius(
  position: Coordinates,
  pois: PoiItem[],
  radius = POI_PROXIMITY_METERS,
): PoiItem[] {
  return pois
    .filter((poi) => isSupportedPoiCategory(poi.category))
    .map((poi) => ({ poi, distance: distanceMeters(position, poi) }))
    .filter(({ distance }) => distance <= radius)
    .sort((a, b) => a.distance - b.distance)
    .map(({ poi }) => poi);
}

export interface PoiProximityResult {
  /** POIs atualmente dentro da área. */
  inside: Map<string, PoiItem>;

  /** Todos os POIs que ENTRARAM na área nesta atualização. */
  announces: PoiItem[];
}

/**
 * Detecta entradas na área de proximidade usando somente a posição atual do usuário.
 *
 * - Um POI que já está dentro não é repetido.
 * - Quando vários POIs entram na mesma atualização, todos são anunciados.
 * - A ordem segue a proximidade.
 * - Ao sair da área + folga, o POI pode ser anunciado novamente em uma nova entrada.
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

  // Mantém POIs que já estavam dentro mesmo se a consulta espacial tiver mudado.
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
      (wasInside && distance <= POI_PROXIMITY_METERS + POI_EXIT_HYSTERESIS_METERS);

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
 * Expande abreviações comuns de endereços antes de enviar o texto ao TTS.
 * Mantém o nome original para exibição no mapa.
 */
export function normalizeSpeechPlaceName(value: string): string {
  const replacements: Array<[RegExp, string]> = [
    [/(^|[\s,])Pç\.?(?=\s)/gi, '$1Praça'],
    [/(^|[\s,])Pça\.?(?=\s)/gi, '$1Praça'],
    [/(^|[\s,])R\.?(?=\s)/gi, '$1Rua'],
    [/(^|[\s,])Av\.?(?=\s)/gi, '$1Avenida'],
    [/(^|[\s,])Rod\.?(?=\s)/gi, '$1Rodovia'],
    [/(^|[\s,])Al\.?(?=\s)/gi, '$1Alameda'],
    [/(^|[\s,])Tv\.?(?=\s)/gi, '$1Travessa'],
    [/(^|[\s,])Estr\.?(?=\s)/gi, '$1Estrada'],
  ];

  return replacements
    .reduce((text, [pattern, replacement]) => text.replace(pattern, replacement), value)
    .replace(/\s+/g, ' ')
    .trim();
}

const stripAccents = (value: string) =>
  value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** O nome já cita a categoria? Evita falar "Hospital Hospital Municipal". */
export function nameMentionsCategory(name: string, categoryLabel: string): boolean {
  return stripAccents(name).includes(stripAccents(categoryLabel));
}