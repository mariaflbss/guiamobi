import { useEffect, useState } from 'react';
import { PoiItem, poiService } from '../services/api/poiService';
import { Coordinates } from '../types/location';
import { isSupportedPoiCategory } from '../utils/poiProximity';

/**
 * Pontos de referÃªncia reais prÃ³ximos a um ponto (US09). MantÃ©m apenas
 * as categorias definidas para orientaÃ§Ã£o: hospital, farmÃ¡cia, banco e praÃ§a.
 * A posiÃ§Ã£o Ã© arredondada para reaproveitar cache sem consultar a
 * fonte pÃºblica a cada pequena variaÃ§Ã£o do GPS.
 */
const POI_CATEGORIES: PoiItem['category'][] = ['hospital', 'clinic', 'pharmacy', 'dentist', 'bank', 'square'];
const clientCache = new Map<string, PoiItem[]>();
const clientPending = new Map<string, { promise: Promise<PoiItem[]>; controller: AbortController; refs: number }>();
const MAX_CLIENT_CACHE = 60;
const POI_CELL_DEGREES = 0.01;
// A consulta Ã© feita no CENTRO da cÃ©lula com folga sobre o raio de 1 km (meia
// diagonal da cÃ©lula ~160 m). Assim qualquer posiÃ§Ã£o dentro da cÃ©lula tem
// cobertura local mais enxuta e reduz a quantidade de dados consultados.
const QUERY_RADIUS_METERS = 1_500;
const MAX_ATTEMPTS = 2;

function remember(key: string, value: PoiItem[]): void {
  clientCache.delete(key);
  clientCache.set(key, value);
  while (clientCache.size > MAX_CLIENT_CACHE) {
    const oldest = clientCache.keys().next().value;
    if (oldest === undefined) break;
    clientCache.delete(oldest);
  }
}

function loadCell(key: string, center: Coordinates): { promise: Promise<PoiItem[]>; release: () => void } {
  const cached = clientCache.get(key);
  if (cached) return { promise: Promise.resolve(cached), release: () => undefined };
  let entry = clientPending.get(key);
  if (!entry) {
    const controller = new AbortController();
    const promise: Promise<PoiItem[]> = poiService.nearby(center, QUERY_RADIUS_METERS, POI_CATEGORIES, controller.signal).then((response) => {
      // Garantia extra: nunca expÃµe categorias fora da lista, mesmo que a API devolva mais.
      const result = response.filter((poi) => isSupportedPoiCategory(poi.category));
      // Resultado vazio pode ser uma falha transitÃ³ria do Overpass/API. NÃ£o
      // congelamos a cÃ©lula com [] no cache; a chamada seguinte poderÃ¡ tentar novamente.
      if (result.length > 0) remember(key, result);
      return result;
    }).finally(() => {
      if (clientPending.get(key)?.promise === promise) clientPending.delete(key);
    });
    entry = { promise, controller, refs: 0 };
    clientPending.set(key, entry);
  }
  entry.refs += 1;
  const current = entry;
  let released = false;
  // A consulta de orientaÃ§Ã£o Ã© relativamente pesada (Overpass). Se o GPS
  // cruzar a cÃ©lula enquanto a resposta ainda estÃ¡ chegando, mantemos a
  // requisiÃ§Ã£o em voo para que ela possa preencher o cache e ser exibida assim
  // que chegar. O resultado continua protegido pelo `cancelled` do hook, entÃ£o
  // uma tela que saiu nÃ£o recebe atualizaÃ§Ã£o tardia.
  return {
    promise: current.promise,
    release: () => {
      if (released) return;
      released = true;
      current.refs -= 1;
    },
  };
}

export function useNearbyPois(center: Coordinates | null | undefined, enabled = true) {
  const [items, setItems] = useState<PoiItem[]>([]);
  // NÃ£o consultamos o Overpass a cada pequena variaÃ§Ã£o do GPS. Uma cÃ©lula de
  // aproximadamente 220 m mantÃ©m boa cobertura sobre o raio de 1 km e
  // reduz bastante o nÃºmero de chamadas durante a simulaÃ§Ã£o.
  const key = center
    ? `${(Math.round(center.latitude / POI_CELL_DEGREES) * POI_CELL_DEGREES).toFixed(3)},${(Math.round(center.longitude / POI_CELL_DEGREES) * POI_CELL_DEGREES).toFixed(3)}`
    : null;

  useEffect(() => {
    if (!enabled || !center || !key) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let release: () => void = () => undefined;
    const cellCenter: Coordinates = {
      latitude: Math.round(center.latitude / POI_CELL_DEGREES) * POI_CELL_DEGREES,
      longitude: Math.round(center.longitude / POI_CELL_DEGREES) * POI_CELL_DEGREES,
    };
    const attempt = (n: number) => {
      const loaded = loadCell(key, cellCenter);
      release = loaded.release;
      loaded.promise
        .then((result) => {
          if (cancelled) return;
          if (result.length > 0) {
            setItems(result);
            return;
          }
          // NÃ£o achou nenhum POI nesta tentativa. Tenta novamente nesta mesma
          // cÃ©lula antes de desistir, porque o serviÃ§o pÃºblico pode responder vazio
          // durante uma oscilaÃ§Ã£o.
          if (n < MAX_ATTEMPTS) {
            timer = setTimeout(() => attempt(n + 1), 1800 * n);
          }
        })
        .catch(() => {
          // NÃ£o apaga os POIs anteriores sÃ³ porque uma consulta transitÃ³ria
          // falhou (a fonte pÃºblica Ã s vezes oscila): tenta de novo com espera
          // crescente, sem bloquear a tela.
          release();
          if (cancelled || n >= MAX_ATTEMPTS) return;
          timer = setTimeout(() => attempt(n + 1), 1500 * n);
        });
    };
    attempt(1);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      release();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);

  return items;
}
