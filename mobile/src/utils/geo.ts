import { Coordinates } from '../types/location';

/** Distância em metros entre duas coordenadas (fórmula de Haversine). */
export function distanceMeters(a: Coordinates, b: Coordinates): number {
  const earthRadius = 6371000;
  const toRad = (value: number) => (value * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * earthRadius * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/**
 * Menor distância (m) entre um ponto e uma linha poligonal (ex.: o traçado de uma
 * rota). Usa projeção local equiretangular, suficiente para distâncias de poucas
 * centenas de metros. Retorna Infinity quando a linha não tem pontos.
 */
export function distanceToPathMeters(point: Coordinates, path: Coordinates[]): number {
  if (path.length === 0) return Infinity;
  if (path.length === 1) return distanceMeters(point, path[0]);

  const metersPerLat = 111_320;
  const metersPerLon = 111_320 * Math.cos((point.latitude * Math.PI) / 180);
  // O ponto fica na origem (0, 0); cada vértice é convertido para metros relativos a ele.
  const toXY = (c: Coordinates) => ({
    x: (c.longitude - point.longitude) * metersPerLon,
    y: (c.latitude - point.latitude) * metersPerLat,
  });

  let best = Infinity;
  let a = toXY(path[0]);
  for (let i = 1; i < path.length; i += 1) {
    const b = toXY(path[i]);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lengthSquared = dx * dx + dy * dy;
    const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, -(a.x * dx + a.y * dy) / lengthSquared));
    best = Math.min(best, Math.hypot(a.x + t * dx, a.y + t * dy));
    a = b;
  }
  return best;
}
