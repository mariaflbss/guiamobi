import { withDatabase } from '../../database';

export type AppLogLevel = 'error' | 'warn' | 'info';

export interface AppLogEntry {
  id: string;
  level: AppLogLevel;
  category: string;
  code: string;
  endpoint: string;
  message: string;
  occurredAt: string;
}

const MAX_LOG_ENTRIES = 200;

function createId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function sanitizeEndpoint(path: string): string {
  const rawPath = path.split('?')[0]?.trim() || '/';
  const normalized = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
  return normalized.length > 180 ? normalized.slice(0, 180) : normalized;
}

function sanitizeMessage(message: string): string {
  const normalized = message.replace(/[\r\n\t]+/g, ' ').trim();
  return normalized.length > 240 ? normalized.slice(0, 240) : normalized;
}

async function writeLog(entry: Omit<AppLogEntry, 'id' | 'occurredAt'>): Promise<void> {
  try {
    const occurredAt = new Date().toISOString();
    const id = createId();

    await withDatabase(async (db) => {
      await db.runAsync(
        `INSERT INTO app_logs
          (id, level, category, code, endpoint, message, occurred_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          entry.level,
          entry.category.slice(0, 60),
          entry.code.slice(0, 80),
          sanitizeEndpoint(entry.endpoint),
          sanitizeMessage(entry.message),
          occurredAt,
        ],
      );

      await db.runAsync(
        `DELETE FROM app_logs
         WHERE id NOT IN (
           SELECT id FROM app_logs
           ORDER BY occurred_at DESC
           LIMIT ?
         )`,
        [MAX_LOG_ENTRIES],
      );
    });
  } catch {
    // Logging must never become a new app failure or expose sensitive data
    // through a fallback console dump.
  }
}

export const appLogService = {
  error(category: string, code: string, endpoint: string, message: string): Promise<void> {
    return writeLog({ level: 'error', category, code, endpoint, message });
  },

  warn(category: string, code: string, endpoint: string, message: string): Promise<void> {
    return writeLog({ level: 'warn', category, code, endpoint, message });
  },

  info(category: string, code: string, endpoint: string, message: string): Promise<void> {
    return writeLog({ level: 'info', category, code, endpoint, message });
  },

  async getRecent(limit = 50): Promise<AppLogEntry[]> {
    const safeLimit = Math.min(Math.max(Math.floor(limit), 1), MAX_LOG_ENTRIES);

    try {
      return await withDatabase(async (db) => {
        const rows = await db.getAllAsync<{
          id: string;
          level: AppLogLevel;
          category: string;
          code: string;
          endpoint: string;
          message: string;
          occurred_at: string;
        }>(
          `SELECT id, level, category, code, endpoint, message, occurred_at
           FROM app_logs
           ORDER BY occurred_at DESC
           LIMIT ?`,
          [safeLimit],
        );

        return rows.map((row) => ({
          id: row.id,
          level: row.level,
          category: row.category,
          code: row.code,
          endpoint: row.endpoint,
          message: row.message,
          occurredAt: row.occurred_at,
        }));
      });
    } catch {
      return [];
    }
  },
};
