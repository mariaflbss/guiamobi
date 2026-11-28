import { withDatabase } from '../index';

export type TripPerformanceReport = {
  tripCount: number;
  averageDurationMinutes: number;
};

export type RecordTripPerformanceInput = {
  durationMinutes: number;
  stopsCount: number | null;
  startedAt: string;
  arrivedAt: string;
};

const RECORDING_PURPOSE = 'melhoria do serviço e apoio ao planejamento';

export const tripPerformanceRepository = {
  async record(input: RecordTripPerformanceInput): Promise<void> {
    const id = `performance-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    await withDatabase(async (db) => {
      await db.runAsync(
        `INSERT INTO trip_performance (
          id, duration_minutes, stops_count, started_at, arrived_at, recorded_for, recorded_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          Math.max(1, Math.round(input.durationMinutes)),
          input.stopsCount,
          input.startedAt,
          input.arrivedAt,
          RECORDING_PURPOSE,
          new Date().toISOString(),
        ],
      );
    });
  },

  async getReport(referenceDate: Date = new Date()): Promise<TripPerformanceReport> {
    const monthStart = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), 1, 0, 0, 0, 0).toISOString();
    const nextMonth = new Date(referenceDate.getFullYear(), referenceDate.getMonth() + 1, 1, 0, 0, 0, 0).toISOString();

    return withDatabase(async (db) => {
      const row = await db.getFirstAsync<{
        trip_count: number | null;
        average_duration: number | null;
      }>(
        `SELECT
           COUNT(*) AS trip_count,
           AVG(duration_minutes) AS average_duration
         FROM trip_performance
         WHERE recorded_at >= ? AND recorded_at < ?`,
        [monthStart, nextMonth],
      );

      return {
        tripCount: Number(row?.trip_count ?? 0),
        averageDurationMinutes: Math.round(Number(row?.average_duration ?? 0)),
      };
    });
  },

  async clear(): Promise<void> {
    await withDatabase(async (db) => {
      await db.runAsync('DELETE FROM trip_performance');
    });
  },
};

export { RECORDING_PURPOSE };
