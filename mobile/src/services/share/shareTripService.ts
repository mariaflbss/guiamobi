import { Share } from 'react-native';
import { TripSummary } from '../../navigation/types';
import { Coordinates } from '../../types/location';

export interface TrackingShareData {
  lineCode: string;
  lineName: string;
  destinationLabel: string;
  boardingStopName?: string | null;
  alightingStopName?: string | null;
  currentLocation: Coordinates;
}

function formatCoordinate(value: number): string {
  return value.toFixed(6);
}

function buildMapsUrl(location: Coordinates): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${location.latitude},${location.longitude}`,
  )}`;
}

export function buildTrackingShareMessage(data: TrackingShareData): string {
  const routeLines = [
    `Linha: ${data.lineCode} — ${data.lineName}`,
    `Destino: ${data.destinationLabel}`,
  ];

  if (data.boardingStopName) {
    routeLines.push(`Embarque: ${data.boardingStopName}`);
  }

  if (data.alightingStopName) {
    routeLines.push(`Desembarque: ${data.alightingStopName}`);
  }

  return [
    'Estou em viagem pelo GuiaMobi.',
    ...routeLines,
    `Localização atual: ${formatCoordinate(data.currentLocation.latitude)}, ${formatCoordinate(data.currentLocation.longitude)}`,
    `Mapa: ${buildMapsUrl(data.currentLocation)}`,
  ].join('\n');
}

export function buildTripSummaryShareMessage(
  placeName: string,
  trip: TripSummary,
  durationText: string,
  stopsText: string | null,
  arrivalTimeText: string,
): string {
  return [
    'Resumo da viagem — GuiaMobi',
    `Linha: ${trip.lineCode} — ${trip.lineName}`,
    `Destino: ${placeName || trip.destinationLabel}`,
    `Duração: ${durationText}`,
    ...(stopsText ? [`Paradas: ${stopsText}`] : []),
    `Chegada: ${arrivalTimeText}`,
  ].join('\n');
}

export async function shareText(
  message: string,
  title: string,
): Promise<boolean> {
  try {
    const result = await Share.share(
      { message, title },
      { dialogTitle: title },
    );

    return result.action === Share.sharedAction;
  } catch {
    return false;
  }
}
