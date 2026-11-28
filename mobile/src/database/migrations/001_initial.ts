import * as SQLite from 'expo-sqlite';

/**
 * Migrações do banco local (favoritos e histórico - US07), versionadas com
 * PRAGMA user_version para rodar cada etapa uma única vez, inclusive em
 * aparelhos que já tinham o banco da versão anterior.
 */
export async function runMigrations(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA journal_mode = WAL;');

  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const version = row?.user_version ?? 0;

  if (version < 1) {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS favorites (
        id TEXT PRIMARY KEY NOT NULL,
        nickname TEXT NOT NULL,
        address TEXT NOT NULL,
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS search_history (
        id TEXT PRIMARY KEY NOT NULL,
        origin_label TEXT NOT NULL,
        origin_latitude REAL NOT NULL,
        origin_longitude REAL NOT NULL,
        destination_label TEXT NOT NULL,
        destination_latitude REAL NOT NULL,
        destination_longitude REAL NOT NULL,
        searched_at TEXT NOT NULL
      );

      PRAGMA user_version = 1;
    `);
  }

  if (version < 2) {
    // Tipo do favorito (ícone/cor), linha e duração escolhidas no histórico,
    // e linhas favoritas (seção "Linhas favoritas" dos mockups).
    await db.execAsync(`
      ALTER TABLE favorites ADD COLUMN kind TEXT NOT NULL DEFAULT 'other';
      ALTER TABLE search_history ADD COLUMN line_code TEXT;
      ALTER TABLE search_history ADD COLUMN duration_minutes INTEGER;

      CREATE TABLE IF NOT EXISTS favorite_lines (
        line_id TEXT PRIMARY KEY NOT NULL,
        code TEXT NOT NULL,
        name TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      PRAGMA user_version = 2;
    `);
  }

  if (version < 3) {
    // Os dados locais pertencem à conta autenticada. As versões anteriores
    // não guardavam o usuário e, portanto, essas linhas antigas não podem ser
    // atribuídas com segurança a uma conta específica. Elas ficam órfãs
    // (não são exibidas) e os novos registros passam a ter user_id.
    await db.execAsync(`
      ALTER TABLE favorites ADD COLUMN user_id TEXT;
      ALTER TABLE search_history ADD COLUMN user_id TEXT;

      CREATE INDEX IF NOT EXISTS idx_favorites_user_id ON favorites(user_id);
      CREATE INDEX IF NOT EXISTS idx_search_history_user_id ON search_history(user_id);

      -- favorite_lines tinha line_id como chave única global. Recriamos a
      -- tabela para permitir a mesma linha favoritada por contas diferentes.
      DROP TABLE IF EXISTS favorite_lines;
      CREATE TABLE favorite_lines (
        user_id TEXT NOT NULL,
        line_id TEXT NOT NULL,
        code TEXT NOT NULL,
        name TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (user_id, line_id)
      );
      CREATE INDEX IF NOT EXISTS idx_favorite_lines_user_id ON favorite_lines(user_id);

      PRAGMA user_version = 3;
    `);
  }

  if (version < 4) {
    // Regra US07: a mesma conta não pode cadastrar o mesmo endereço na mesma
    // categoria mais de uma vez, mesmo usando apelidos diferentes.
    await db.execAsync(`
      ALTER TABLE favorites ADD COLUMN address_normalized TEXT NOT NULL DEFAULT '';

      UPDATE favorites
      SET address_normalized = lower(trim(replace(replace(replace(replace(address, '.', ' '), ',', ' '), '-', ' '), '  ', ' ')));

      -- Remove duplicidades antigas antes de criar a restrição. Mantém o
      -- registro mais antigo de cada combinação válida.
      DELETE FROM favorites
      WHERE user_id IS NOT NULL
        AND rowid NOT IN (
          SELECT MIN(rowid)
          FROM favorites
          WHERE user_id IS NOT NULL
          GROUP BY user_id, kind, address_normalized
        );

      CREATE UNIQUE INDEX IF NOT EXISTS uq_favorites_user_kind_address
        ON favorites(user_id, kind, address_normalized);

      PRAGMA user_version = 4;
    `);
  }


  if (version < 5) {
    // Reforça a regra de unicidade usando exatamente a mesma normalização
    // aplicada no cadastro. A versão 4 usava uma normalização SQL que não
    // removia acentos e podia deixar passar endereços equivalentes.
    const rows = await db.getAllAsync<{ rowid: number; user_id: string | null; kind: string; address: string }>(
      'SELECT rowid, user_id, kind, address FROM favorites'
    );

    const seen = new Set<string>();
    const duplicateRowIds: number[] = [];

    for (const row of rows) {
      const normalized = normalizeFavoriteAddress(row.address);
      await db.runAsync(
        'UPDATE favorites SET address_normalized = ? WHERE rowid = ?',
        [normalized, row.rowid]
      );

      if (!row.user_id) continue;
      const key = `${row.user_id}\u0000${row.kind}\u0000${normalized}`;
      if (seen.has(key)) duplicateRowIds.push(row.rowid);
      else seen.add(key);
    }

    for (const rowid of duplicateRowIds) {
      await db.runAsync('DELETE FROM favorites WHERE rowid = ?', [rowid]);
    }

    await db.execAsync(`
      DROP INDEX IF EXISTS uq_favorites_user_kind_address;
      CREATE UNIQUE INDEX uq_favorites_user_kind_address
        ON favorites(user_id, kind, address_normalized);
      PRAGMA user_version = 5;
    `);
  }

  if (version < 6) {
    // Cache persistente de rotas e horários já consultados (US16).
    // O payload guarda também paradas e traçado retornados pela API, permitindo
    // reabrir a rota e o mapa sem uma nova requisição imediata.
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS route_cache (
        user_id TEXT NOT NULL,
        cache_key TEXT NOT NULL,
        origin_label TEXT NOT NULL,
        origin_latitude REAL NOT NULL,
        origin_longitude REAL NOT NULL,
        destination_label TEXT NOT NULL,
        destination_latitude REAL NOT NULL,
        destination_longitude REAL NOT NULL,
        payload_json TEXT NOT NULL,
        cached_at TEXT NOT NULL,
        PRIMARY KEY (user_id, cache_key)
      );

      CREATE INDEX IF NOT EXISTS idx_route_cache_user_cached_at
        ON route_cache(user_id, cached_at DESC);

      PRAGMA user_version = 6;
    `);
  }

  if (version < 7) {
    // Notificações sobre alterações nas linhas (US17). Tudo é por usuário, como
    // favoritos e histórico: trocar de conta não mistura inscrições nem avisos.
    //  - notification_preferences: chave geral + controle de sincronização com a API;
    //  - line_subscriptions: linhas acompanhadas;
    //  - line_notices: avisos já recebidos (também serve para não repetir notificação).
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS notification_preferences (
        user_id TEXT PRIMARY KEY NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 0,
        sync_pending INTEGER NOT NULL DEFAULT 0,
        initialized INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS line_subscriptions (
        user_id TEXT NOT NULL,
        line_id TEXT NOT NULL,
        code TEXT NOT NULL,
        name TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (user_id, line_id)
      );

      CREATE TABLE IF NOT EXISTS line_notices (
        user_id TEXT NOT NULL,
        notice_key TEXT NOT NULL,
        line_id TEXT NOT NULL,
        code TEXT NOT NULL,
        name TEXT NOT NULL,
        kind TEXT NOT NULL,
        title TEXT NOT NULL,
        body TEXT,
        created_at TEXT NOT NULL,
        read_at TEXT,
        PRIMARY KEY (user_id, notice_key)
      );

      CREATE INDEX IF NOT EXISTS idx_line_notices_user_created_at
        ON line_notices(user_id, created_at DESC);

      PRAGMA user_version = 7;
    `);
  }

  if (version < 8) {
    // Avaliações, observações e relatos da viagem (US19). Os registros ficam
    // vinculados à conta local para permitir consulta posterior sem misturar usuários.
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS trip_feedback (
        id TEXT PRIMARY KEY NOT NULL,
        user_id TEXT NOT NULL,
        place_name TEXT NOT NULL,
        line_code TEXT NOT NULL,
        line_name TEXT NOT NULL,
        duration_minutes INTEGER,
        stops_count INTEGER,
        started_at TEXT NOT NULL,
        arrived_at TEXT NOT NULL,
        rating INTEGER,
        information_accuracy INTEGER,
        alert_helpfulness INTEGER,
        note TEXT,
        problem_type TEXT,
        problem_description TEXT,
        problem_photo_uri TEXT,
        problem_audio_uri TEXT,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_trip_feedback_user_created_at
        ON trip_feedback(user_id, created_at DESC);

      PRAGMA user_version = 8;
    `);
  }

  if (version < 9) {
    // US25: registra apenas métricas agregáveis da viagem, sem nome, e-mail,
    // localização ou identificador da conta. O objetivo do registro é apoiar
    // a melhoria do serviço e o planejamento por meio de estatísticas locais.
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS trip_performance (
        id TEXT PRIMARY KEY NOT NULL,
        duration_minutes INTEGER NOT NULL,
        stops_count INTEGER,
        started_at TEXT NOT NULL,
        arrived_at TEXT NOT NULL,
        recorded_for TEXT NOT NULL,
        recorded_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_trip_performance_recorded_at
        ON trip_performance(recorded_at DESC);

      PRAGMA user_version = 9;
    `);
  }

  if (version < 10) {
    // US27: registra falhas críticas do aplicativo, principalmente comunicação
    // com a API, sem guardar URL completa, parâmetros, tokens, localização ou
    // dados pessoais. Mantemos somente metadados técnicos necessários para diagnóstico.
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS app_logs (
        id TEXT PRIMARY KEY NOT NULL,
        level TEXT NOT NULL,
        category TEXT NOT NULL,
        code TEXT NOT NULL,
        endpoint TEXT NOT NULL,
        message TEXT NOT NULL,
        occurred_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_app_logs_occurred_at
        ON app_logs(occurred_at DESC);

      PRAGMA user_version = 10;
    `);
  }


  if (version < 11) {
    // US28: registra a origem da viagem concluída para que o histórico mostre
    // o percurso completo origem → destino, sem exigir uma nova tabela.
    await db.execAsync(`
      ALTER TABLE trip_feedback ADD COLUMN origin_label TEXT NOT NULL DEFAULT 'Origem não informada';

      PRAGMA user_version = 11;
    `);
  }

}


function normalizeFavoriteAddress(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}
