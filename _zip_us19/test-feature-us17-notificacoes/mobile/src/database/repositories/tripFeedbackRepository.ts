import { secureStorageService } from '../../services/storage/secureStorageService';
import { SECURE_STORE_KEYS } from '../../constants/config';
import { withDatabase } from '../index';

export type TripProblemType = 'information' | 'alert' | 'line' | 'stop' | 'other';

export interface SaveTripFeedbackInput {
  tripKey: string;
  lineCode: string;
  destinationLabel: string;
  startedAt: string;
  completedAt: string;
  rating: number | null;
  informationAccuracy: number | null;
  alertHelpfulness: number | null;
  comment: string | null;
  problemType: TripProblemType | null;
  audioUri: string | null;
}

export const tripFeedbackRepository = {
  async save(input: SaveTripFeedbackInput): Promise<void> {
    const userId = await requireCurrentUserId();
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

    await withDatabase(async (db) => {
      await db.runAsync(
        `INSERT OR REPLACE INTO trip_feedback
          (id, user_id, trip_key, line_code, destination_label, started_at, completed_at,
           rating, information_accuracy, alert_helpfulness, comment, problem_type, audio_uri)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          userId,
          input.tripKey,
          input.lineCode,
          input.destinationLabel,
          input.startedAt,
          input.completedAt,
          input.rating,
          input.informationAccuracy,
          input.alertHelpfulness,
          input.comment,
          input.problemType,
          input.audioUri,
        ],
      );
    });
  },
};

async function getCurrentUserId(): Promise<string | null> {
  const user = await secureStorageService.getObject<{ id?: string }>(SECURE_STORE_KEYS.USER);
  return user?.id ?? null;
}

async function requireCurrentUserId(): Promise<string> {
  const userId = await getCurrentUserId();
  if (!userId) throw new Error('Usuário não autenticado.');
  return userId;
}
