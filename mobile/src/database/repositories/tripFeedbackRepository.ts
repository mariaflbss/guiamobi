import { withDatabase } from '../index';

export type TripFeedbackRecord = {
  id: string;
  userId: string;
  originLabel: string;
  placeName: string;
  lineCode: string;
  lineName: string;
  durationMinutes: number | null;
  stopsCount: number | null;
  startedAt: string;
  arrivedAt: string;
  rating: number | null;
  informationAccuracy: number | null;
  alertHelpfulness: number | null;
  note: string | null;
  problemType: string | null;
  problemDescription: string | null;
  problemPhotoUri: string | null;
  problemAudioUri: string | null;
  createdAt: string;
};

export type SaveTripFeedbackInput = Omit<TripFeedbackRecord, 'id' | 'createdAt'> & {
  id?: string;
  createdAt?: string;
};

export const tripFeedbackRepository = {
  async save(input: SaveTripFeedbackInput): Promise<TripFeedbackRecord> {
    const record: TripFeedbackRecord = {
      ...input,
      id: input.id ?? `feedback-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      createdAt: input.createdAt ?? new Date().toISOString(),
    };

    await withDatabase(async (db) => {
      await db.runAsync(
        `INSERT OR REPLACE INTO trip_feedback (
          id, user_id, origin_label, place_name, line_code, line_name, duration_minutes,
          stops_count, started_at, arrived_at, rating, information_accuracy,
          alert_helpfulness, note, problem_type, problem_description,
          problem_photo_uri, problem_audio_uri, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          record.id,
          record.userId,
          record.originLabel,
          record.placeName,
          record.lineCode,
          record.lineName,
          record.durationMinutes,
          record.stopsCount,
          record.startedAt,
          record.arrivedAt,
          record.rating,
          record.informationAccuracy,
          record.alertHelpfulness,
          record.note,
          record.problemType,
          record.problemDescription,
          record.problemPhotoUri,
          record.problemAudioUri,
          record.createdAt,
        ],
      );
    });

    return record;
  },

  async listByUser(
    userId: string,
    options: { limit?: number; referenceDate?: Date } = {},
  ): Promise<TripFeedbackRecord[]> {
    const limit = Math.max(1, Math.min(10, options.limit ?? 10));
    const referenceDate = options.referenceDate ?? new Date();
    const monthStart = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), 1, 0, 0, 0, 0).toISOString();
    const nextMonth = new Date(referenceDate.getFullYear(), referenceDate.getMonth() + 1, 1, 0, 0, 0, 0).toISOString();

    return withDatabase(async (db) => {
      const rows = await db.getAllAsync<{
        id: string;
        user_id: string;
        origin_label: string;
        place_name: string;
        line_code: string;
        line_name: string;
        duration_minutes: number | null;
        stops_count: number | null;
        started_at: string;
        arrived_at: string;
        rating: number | null;
        information_accuracy: number | null;
        alert_helpfulness: number | null;
        note: string | null;
        problem_type: string | null;
        problem_description: string | null;
        problem_photo_uri: string | null;
        problem_audio_uri: string | null;
        created_at: string;
      }>(
        `SELECT * FROM trip_feedback
         WHERE user_id = ?
           AND created_at >= ?
           AND created_at < ?
         ORDER BY created_at DESC
         LIMIT ?`,
        [userId, monthStart, nextMonth, limit],
      );

      return rows.map((row) => ({
        id: row.id,
        userId: row.user_id,
        originLabel: row.origin_label,
        placeName: row.place_name,
        lineCode: row.line_code,
        lineName: row.line_name,
        durationMinutes: row.duration_minutes,
        stopsCount: row.stops_count,
        startedAt: row.started_at,
        arrivedAt: row.arrived_at,
        rating: row.rating,
        informationAccuracy: row.information_accuracy,
        alertHelpfulness: row.alert_helpfulness,
        note: row.note,
        problemType: row.problem_type,
        problemDescription: row.problem_description,
        problemPhotoUri: row.problem_photo_uri,
        problemAudioUri: row.problem_audio_uri,
        createdAt: row.created_at,
      }));
    });
  },

  async clearByUser(userId: string): Promise<void> {
    await withDatabase(async (db) => {
      await db.runAsync('DELETE FROM trip_feedback WHERE user_id = ?', [userId]);
    });
  },
};
