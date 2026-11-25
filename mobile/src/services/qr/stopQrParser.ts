export interface StopQrPayload {
  stopId: string;
}

/**
 * Parser preparado para o formato de projeto já adotado:
 * guiamobi://parada/<id> (sem inventar um formato físico diferente para o QR).
 */
export function parseStopQr(value: string): StopQrPayload | null {
  const raw = value.trim();
  const match = /^guiamobi:\/\/parada\/([^/?#]+)$/i.exec(raw);
  if (!match) return null;

  try {
    const stopId = decodeURIComponent(match[1]).trim();
    return stopId ? { stopId } : null;
  } catch {
    return null;
  }
}
