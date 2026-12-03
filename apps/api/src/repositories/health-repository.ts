import { DatabaseError } from '../errors/api-error';

export interface D1ConnectivityResult {
  connected: boolean;
  schemaReady: boolean;
}

export class HealthRepository {
  constructor(private readonly db: D1Database) {}

  async checkConnectivity(): Promise<D1ConnectivityResult> {
    try {
      const pingRow = await this.db
        .prepare('SELECT ?1 AS ok')
        .bind(1)
        .first<{ ok: number }>();

      if (!pingRow || pingRow.ok !== 1) {
        return { connected: false, schemaReady: false };
      }

      const coreTables = await this.db
        .prepare(
          `SELECT COUNT(*) AS table_count
           FROM sqlite_master
           WHERE type = 'table' AND name IN (?1, ?2, ?3)`
        )
        .bind('app_metadata', 'users', 'customer_rate_history')
        .first<{ table_count: number }>();

      return {
        connected: true,
        schemaReady: Number(coreTables?.table_count ?? 0) === 3,
      };
    } catch {
      throw new DatabaseError('Unable to reach database');
    }
  }
}
