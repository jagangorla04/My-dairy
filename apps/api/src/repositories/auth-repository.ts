import { ConflictError, ForbiddenError } from '../errors/api-error';

export type UserRole = 'owner' | 'manager';
export type SessionClientType = 'web' | 'mobile';

export interface UserRow {
  id: string;
  username: string;
  full_name: string;
  role: UserRole;
  password_hash: string;
  password_salt: string;
  hash_iterations: number;
  is_active: number;
  created_at: string;
  updated_at: string;
}

export interface PublicUser {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
}

export interface SessionWithUserRow {
  session_id: string;
  client_type: SessionClientType;
  expires_at: string;
  revoked_at: string | null;
  last_seen_at: string;
  user_id: string;
  username: string;
  full_name: string;
  role: UserRole;
  is_active: number;
  user_created_at: string;
}

export interface UserSessionRecord {
  id: string;
  clientType: SessionClientType;
  deviceLabel: string;
  expiresAt: string;
  lastSeenAt: string;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  actorUserId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  summary: string;
  createdAt: string;
}

export interface RateLimitRow {
  rate_key: string;
  failed_count: number;
  window_started_at: string;
  blocked_until: string | null;
}

export function mapPublicUser(row: Pick<UserRow, 'id' | 'username' | 'full_name' | 'role' | 'is_active' | 'created_at'>): PublicUser {
  return {
    id: row.id,
    username: row.username,
    fullName: row.full_name,
    role: row.role,
    isActive: row.is_active === 1,
    createdAt: row.created_at,
  };
}

export class AuthRepository {
  constructor(private readonly db: D1Database) {}

  async countUsers(): Promise<number> {
    const row = await this.db
      .prepare('SELECT COUNT(*) AS total FROM users')
      .first<{ total: number }>();
    return Number(row?.total ?? 0);
  }

  async findUserByUsername(username: string): Promise<UserRow | null> {
    const row = await this.db
      .prepare(
        `SELECT id, username, full_name, role, password_hash, password_salt, hash_iterations, is_active, created_at, updated_at
         FROM users WHERE username = ?1 LIMIT 1`
      )
      .bind(username)
      .first<UserRow>();
    return row ?? null;
  }

  async findUserById(id: string): Promise<UserRow | null> {
    const row = await this.db
      .prepare(
        `SELECT id, username, full_name, role, password_hash, password_salt, hash_iterations, is_active, created_at, updated_at
         FROM users WHERE id = ?1 LIMIT 1`
      )
      .bind(id)
      .first<UserRow>();
    return row ?? null;
  }

  async listUsers(): Promise<PublicUser[]> {
    const { results } = await this.db
      .prepare(
        `SELECT id, username, full_name, role, is_active, created_at
         FROM users ORDER BY CASE role WHEN 'owner' THEN 0 ELSE 1 END, full_name ASC`
      )
      .all<Pick<UserRow, 'id' | 'username' | 'full_name' | 'role' | 'is_active' | 'created_at'>>();
    return results.map(mapPublicUser);
  }

  async createInitialOwnerIfEmpty(input: {
    id: string;
    username: string;
    fullName: string;
    passwordHash: string;
    passwordSalt: string;
    hashIterations: number;
  }): Promise<PublicUser> {
    const now = new Date().toISOString();
    const result = await this.db
      .prepare(
        `INSERT INTO users (id, username, full_name, role, password_hash, password_salt, hash_iterations, is_active, created_at, updated_at)
         SELECT ?1, ?2, ?3, 'owner', ?4, ?5, ?6, 1, ?7, ?7
         WHERE NOT EXISTS (SELECT 1 FROM users)`
      )
      .bind(
        input.id,
        input.username,
        input.fullName,
        input.passwordHash,
        input.passwordSalt,
        input.hashIterations,
        now
      )
      .run();

    if ((result.meta?.changes ?? 0) === 0) {
      throw new ForbiddenError('Initial setup has already been completed');
    }

    return {
      id: input.id,
      username: input.username,
      fullName: input.fullName,
      role: 'owner',
      isActive: true,
      createdAt: now,
    };
  }

  async createUser(input: {
    id: string;
    username: string;
    fullName: string;
    role: UserRole;
    passwordHash: string;
    passwordSalt: string;
    hashIterations: number;
  }): Promise<PublicUser> {
    const now = new Date().toISOString();
    try {
      await this.db
        .prepare(
          `INSERT INTO users (id, username, full_name, role, password_hash, password_salt, hash_iterations, is_active, created_at, updated_at)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 1, ?8, ?8)`
        )
        .bind(
          input.id,
          input.username,
          input.fullName,
          input.role,
          input.passwordHash,
          input.passwordSalt,
          input.hashIterations,
          now
        )
        .run();
    } catch (error) {
      const msg = error instanceof Error ? error.message : '';
      if (msg.includes('UNIQUE') || msg.includes('constraint')) {
        throw new ConflictError('Username is already taken');
      }
      throw error;
    }

    return {
      id: input.id,
      username: input.username,
      fullName: input.fullName,
      role: input.role,
      isActive: true,
      createdAt: now,
    };
  }

  async updateUserStatusAndName(
    id: string,
    updates: { fullName?: string; isActive?: boolean }
  ): Promise<void> {
    const now = new Date().toISOString();
    const existing = await this.findUserById(id);
    if (!existing) {
      return;
    }
    await this.db
      .prepare('UPDATE users SET full_name = ?1, is_active = ?2, updated_at = ?3 WHERE id = ?4')
      .bind(
        updates.fullName ?? existing.full_name,
        updates.isActive === undefined ? existing.is_active : updates.isActive ? 1 : 0,
        now,
        id
      )
      .run();
  }

  async updateUserPassword(
    id: string,
    passwordHash: string,
    passwordSalt: string,
    hashIterations: number
  ): Promise<void> {
    const now = new Date().toISOString();
    await this.db
      .prepare(
        `UPDATE users SET password_hash = ?1, password_salt = ?2, hash_iterations = ?3, updated_at = ?4 WHERE id = ?5`
      )
      .bind(passwordHash, passwordSalt, hashIterations, now, id)
      .run();
  }

  async createSession(input: {
    id: string;
    tokenHash: string;
    userId: string;
    expiresAt: string;
    clientType?: SessionClientType;
    deviceLabel?: string;
  }): Promise<void> {
    const now = new Date().toISOString();
    await this.db
      .prepare(
        `INSERT INTO sessions (id, token_hash, user_id, expires_at, revoked_at, last_seen_at, created_at, client_type, device_label)
         VALUES (?1, ?2, ?3, ?4, NULL, ?5, ?5, ?6, ?7)`
      )
      .bind(
        input.id,
        input.tokenHash,
        input.userId,
        input.expiresAt,
        now,
        input.clientType ?? 'web',
        input.deviceLabel ?? ''
      )
      .run();
  }

  async findActiveSessionByTokenHash(
    tokenHash: string,
    requiredClientType?: SessionClientType
  ): Promise<SessionWithUserRow | null> {
    const now = new Date().toISOString();
    const baseSql = `SELECT
           s.id AS session_id,
           s.client_type,
           s.expires_at,
           s.revoked_at,
           s.last_seen_at,
           u.id AS user_id,
           u.username,
           u.full_name,
           u.role,
           u.is_active,
           u.created_at AS user_created_at
         FROM sessions s
         INNER JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ?1
           AND s.revoked_at IS NULL
           AND s.expires_at > ?2
           AND u.is_active = 1`;

    const row = requiredClientType
      ? await this.db
          .prepare(`${baseSql} AND s.client_type = ?3 LIMIT 1`)
          .bind(tokenHash, now, requiredClientType)
          .first<SessionWithUserRow>()
      : await this.db
          .prepare(`${baseSql} LIMIT 1`)
          .bind(tokenHash, now)
          .first<SessionWithUserRow>();
    return row ?? null;
  }

  async touchSessionLastSeen(sessionId: string, nowIso: string): Promise<void> {
    await this.db
      .prepare('UPDATE sessions SET last_seen_at = ?1 WHERE id = ?2')
      .bind(nowIso, sessionId)
      .run();
  }

  async listActiveSessionsForUser(userId: string): Promise<UserSessionRecord[]> {
    const now = new Date().toISOString();
    const { results } = await this.db
      .prepare(
        `SELECT id, client_type, device_label, expires_at, last_seen_at, created_at
         FROM sessions
         WHERE user_id = ?1 AND revoked_at IS NULL AND expires_at > ?2
         ORDER BY last_seen_at DESC, created_at DESC
         LIMIT 25`
      )
      .bind(userId, now)
      .all<{
        id: string;
        client_type: SessionClientType;
        device_label: string;
        expires_at: string;
        last_seen_at: string;
        created_at: string;
      }>();

    return results.map((row) => ({
      id: row.id,
      clientType: row.client_type,
      deviceLabel: row.device_label,
      expiresAt: row.expires_at,
      lastSeenAt: row.last_seen_at,
      createdAt: row.created_at,
    }));
  }

  async revokeSession(sessionId: string): Promise<void> {
    const now = new Date().toISOString();
    await this.db
      .prepare('UPDATE sessions SET revoked_at = ?1 WHERE id = ?2 AND revoked_at IS NULL')
      .bind(now, sessionId)
      .run();
  }

  async revokeOwnedSession(sessionId: string, userId: string): Promise<boolean> {
    const now = new Date().toISOString();
    const res = await this.db
      .prepare(
        'UPDATE sessions SET revoked_at = ?1 WHERE id = ?2 AND user_id = ?3 AND revoked_at IS NULL'
      )
      .bind(now, sessionId, userId)
      .run();
    return (res.meta?.changes ?? 0) > 0;
  }

  async revokeAllSessionsForUser(userId: string, exceptSessionId?: string): Promise<void> {
    const now = new Date().toISOString();
    if (exceptSessionId) {
      await this.db
        .prepare(
          'UPDATE sessions SET revoked_at = ?1 WHERE user_id = ?2 AND id != ?3 AND revoked_at IS NULL'
        )
        .bind(now, userId, exceptSessionId)
        .run();
      return;
    }

    await this.db
      .prepare('UPDATE sessions SET revoked_at = ?1 WHERE user_id = ?2 AND revoked_at IS NULL')
      .bind(now, userId)
      .run();
  }

  async getRateLimit(rateKey: string): Promise<RateLimitRow | null> {
    const row = await this.db
      .prepare(
        'SELECT rate_key, failed_count, window_started_at, blocked_until FROM auth_rate_limits WHERE rate_key = ?1 LIMIT 1'
      )
      .bind(rateKey)
      .first<RateLimitRow>();
    return row ?? null;
  }

  async upsertRateLimit(row: RateLimitRow): Promise<void> {
    await this.db
      .prepare(
        `INSERT INTO auth_rate_limits (rate_key, failed_count, window_started_at, blocked_until)
         VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT(rate_key) DO UPDATE SET
           failed_count = excluded.failed_count,
           window_started_at = excluded.window_started_at,
           blocked_until = excluded.blocked_until`
      )
      .bind(row.rate_key, row.failed_count, row.window_started_at, row.blocked_until)
      .run();
  }

  async clearRateLimit(rateKey: string): Promise<void> {
    await this.db
      .prepare('DELETE FROM auth_rate_limits WHERE rate_key = ?1')
      .bind(rateKey)
      .run();
  }

  async listAuditLogs(limit = 50): Promise<AuditLogRecord[]> {
    const { results } = await this.db
      .prepare(
        `SELECT id, actor_user_id, action, entity_type, entity_id, summary, created_at
         FROM audit_logs
         ORDER BY created_at DESC
         LIMIT ?1`
      )
      .bind(limit)
      .all<{
        id: string;
        actor_user_id: string | null;
        action: string;
        entity_type: string;
        entity_id: string | null;
        summary: string;
        created_at: string;
      }>();

    return results.map((row) => ({
      id: row.id,
      actorUserId: row.actor_user_id,
      action: row.action,
      entityType: row.entity_type,
      entityId: row.entity_id,
      summary: row.summary,
      createdAt: row.created_at,
    }));
  }

  async writeAuditLog(input: {
    actorUserId: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    summary: string;
  }): Promise<void> {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await this.db
      .prepare(
        `INSERT INTO audit_logs (id, actor_user_id, action, entity_type, entity_id, summary, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`
      )
      .bind(id, input.actorUserId, input.action, input.entityType, input.entityId ?? null, input.summary, now)
      .run();
  }
}
