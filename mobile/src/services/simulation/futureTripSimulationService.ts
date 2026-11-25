import { RouteOption } from '../../types/routes';

export type OccupancyLevel = 'low' | 'moderate' | 'high' | 'veryHigh';

export interface OccupancyEstimate {
  level: OccupancyLevel;
  percentage: number;
  basis: string;
}

export interface FutureTripSimulation {
  targetAt: string;
  lineCode: string | null;
  lineName: string | null;
  durationMinutes: number | null;
  stopsCount: number | null;
  originLabel: string;
  destinationLabel: string;
  occupancy: OccupancyEstimate;
}

/**
 * US22: perfil de lotação demonstrativo. Não representa telemetria real dos
 * ônibus; é um histórico estimado determinístico usado para apoiar o
 * planejamento quando não há uma fonte oficial de lotação futura.
 */
export function estimateOccupancy(targetAt: Date): OccupancyEstimate {
  const day = targetAt.getDay();
  const hour = targetAt.getHours();
  const isWeekend = day === 0 || day === 6;

  if (isWeekend) {
    if (hour >= 11 && hour < 18) {
      return { level: 'moderate', percentage: 55, basis: 'fim de semana, período diurno' };
    }

    return { level: 'low', percentage: 30, basis: 'fim de semana, fora do pico' };
  }

  if ((hour >= 6 && hour < 9) || (hour >= 17 && hour < 20)) {
    return { level: 'veryHigh', percentage: 88, basis: 'dia útil, horário de pico' };
  }

  if (hour >= 9 && hour < 17) {
    return { level: 'moderate', percentage: 62, basis: 'dia útil, período intermediário' };
  }

  return { level: 'low', percentage: 38, basis: 'dia útil, fora do pico' };
}

export function buildFutureTripSimulation(
  route: {
    originLabel: string;
    destinationLabel: string;
    lineCode: string | null;
    lineName: string | null;
    durationMinutes: number | null;
    stopsCount: number | null;
  },
  targetAt: Date,
): FutureTripSimulation {
  return {
    targetAt: targetAt.toISOString(),
    lineCode: route.lineCode,
    lineName: route.lineName,
    durationMinutes: route.durationMinutes,
    stopsCount: route.stopsCount,
    originLabel: route.originLabel,
    destinationLabel: route.destinationLabel,
    occupancy: estimateOccupancy(targetAt),
  };
}

export function pickSimulationRoute(
  options: RouteOption[],
  chosenLineCode: string | null,
): RouteOption | null {
  if (!options.length) return null;
  return options.find((option) => option.lineCode === chosenLineCode) ?? options[0];
}
