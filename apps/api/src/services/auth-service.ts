import {
  ForbiddenError,
  NotFoundError,
  RateLimitError,
  UnauthorizedError,
  ValidationError,
} from '../errors/api-error';
import {
  AuthRepository,
  type AuditLogRecord,
  type PublicUser,
  type SessionClientType,
  type UserRole,
  type UserSessionRecord,
} from '../repositories/auth-repository';
import {
  createCsrfToken,
  generateSessionToken,
  hashPassword,
  PBKDF2_ITERATIONS,
  sha256Base64Url,
  verifyPassword,
} from '../utils/crypto';

export const SESSION_TTL_SECONDS = 12 * 60 * 60; // 12 hours
const LAST_SEEN_TOUCH_INTERVAL_MS = 15 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 5;
const MAX_USERNAME_LOGIN_ATTEMPTS = 10;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const DUMMY_SALT_B64 = 'AAAAAAAAAAAAAAAAAAAAAA';
const DUMMY_HASH_B64 = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

export interface AuthSessionResult {
  user: PublicUser;
  sessionId: string;
  sessionToken: string;
  csrfToken: string;
  expiresAt: string;
  clientType: SessionClientType;
}

export class AuthService {
  constructor(
    private readonly authRepo: AuthRepository,
    private readonly csrfSecret: string
  ) {}

  async getSetupStatus(): Promise<{ needsInitialSetup: boolean }> {
    const count = await this.authRepo.countUsers();
    return { needsInitialSetup: count === 0 };
  }

  async setupInitialOwner(input: {
    username: string;
    fullName: string;
    password: string;
    clientType?: SessionClientType;
    deviceLabel?: string;
  }): Promise<AuthSessionResult> {
    const existingCount = await this.authRepo.countUsers();
    if (existingCount > 0) {
      throw new ForbiddenError('Initial setup has already been completed');
    }

    const normalizedUsername = input.username.trim().toLowerCase();
    const { hash, salt, iterations } = await hashPassword(input.password);
    const userId = crypto.randomUUID();

    // Atomic conditional insert prevents concurrent setup requests from creating multiple Owners
    const user = await this.authRepo.createInitialOwnerIfEmpty({
      id: userId,
      username: normalizedUsername,
      fullName: input.fullName.trim(),
      passwordHash: hash,
      passwordSalt: salt,
      hashIterations: iterations,
    });

    await this.authRepo.writeAuditLog({
      actorUserId: user.id,
      action: 'INITIAL_OWNER_SETUP',
      entityType: 'user',
      entityId: user.id,
      summary: `Initial Owner account created (${user.username})`,
    });

    return this.createAuthenticatedSession(user, {
      clientType: input.clientType,
      deviceLabel: input.deviceLabel,
    });
  }

  async login(input: {
    username: string;
    password: string;
    clientIp: string;
    clientType?: SessionClientType;
    deviceLabel?: string;
  }): Promise<AuthSessionResult> {
    const normalizedUsername = input.username.trim().toLowerCase();
    const ipKey = `ip:${input.clientIp}`;
    const userIpKey = `login:${input.clientIp}:${normalizedUsername}`;
    const userKey = `user:${normalizedUsername}`;

    try {
      await this.assertNotRateLimited(ipKey);
      await this.assertNotRateLimited(userIpKey);
      await this.assertNotRateLimited(userKey);
    } catch (error) {
      if (error instanceof RateLimitError) {
        await this.authRepo.writeAuditLog({
          actorUserId: null,
          action: 'LOGIN_RATE_LIMITED',
          entityType: 'auth',
          entityId: normalizedUsername,
          summary: `Blocked login attempt due to rate limit (${normalizedUsername})`,
        });
      }
      throw error;
    }

    const userRow = await this.authRepo.findUserByUsername(normalizedUsername);
    if (!userRow) {
      // Constant-work dummy PBKDF2 to minimize username enumeration timing signals
      await verifyPassword(input.password, DUMMY_HASH_B64, DUMMY_SALT_B64, PBKDF2_ITERATIONS);
      await this.recordFailedAttempt(ipKey, MAX_LOGIN_ATTEMPTS);
      await this.recordFailedAttempt(userIpKey, MAX_LOGIN_ATTEMPTS);
      await this.recordFailedAttempt(userKey, MAX_USERNAME_LOGIN_ATTEMPTS);
      await this.authRepo.writeAuditLog({
        actorUserId: null,
        action: 'LOGIN_FAILED',
        entityType: 'auth',
        entityId: normalizedUsername,
        summary: `Failed login attempt for unknown username (${normalizedUsername})`,
      });
      throw new UnauthorizedError('Invalid username or password');
    }

    const validPassword = await verifyPassword(
      input.password,
      userRow.password_hash,
      userRow.password_salt,
      userRow.hash_iterations
    );

    if (!validPassword || userRow.is_active !== 1) {
      await this.recordFailedAttempt(ipKey, MAX_LOGIN_ATTEMPTS);
      await this.recordFailedAttempt(userIpKey, MAX_LOGIN_ATTEMPTS);
      await this.recordFailedAttempt(userKey, MAX_USERNAME_LOGIN_ATTEMPTS);
      await this.authRepo.writeAuditLog({
        actorUserId: userRow.id,
        action: 'LOGIN_FAILED',
        entityType: 'auth',
        entityId: userRow.id,
        summary: `Failed login attempt for ${userRow.username}`,
      });
      throw new UnauthorizedError('Invalid username or password');
    }

    await this.authRepo.clearRateLimit(ipKey);
    await this.authRepo.clearRateLimit(userIpKey);
    await this.authRepo.clearRateLimit(userKey);

    const publicUser: PublicUser = {
      id: userRow.id,
      username: userRow.username,
      fullName: userRow.full_name,
      role: userRow.role,
      isActive: userRow.is_active === 1,
      createdAt: userRow.created_at,
    };

    const clientType = input.clientType ?? 'web';
    await this.authRepo.writeAuditLog({
      actorUserId: publicUser.id,
      action: 'LOGIN',
      entityType: 'session',
      entityId: publicUser.id,
      summary: `User ${publicUser.username} (${publicUser.role}) signed in via ${clientType}`,
    });

    return this.createAuthenticatedSession(publicUser, {
      clientType,
      deviceLabel: input.deviceLabel,
    });
  }

  async authenticateToken(
    sessionToken: string,
    expectedClientType: SessionClientType = 'web'
  ): Promise<{
    user: PublicUser;
    sessionId: string;
    csrfToken: string;
    expiresAt: string;
    clientType: SessionClientType;
  } | null> {
    if (!sessionToken) {
      return null;
    }

    const tokenHash = await sha256Base64Url(sessionToken);
    const sessionRow = await this.authRepo.findActiveSessionByTokenHash(
      tokenHash,
      expectedClientType
    );
    if (!sessionRow) {
      return null;
    }

    const lastSeenMs = Date.parse(sessionRow.last_seen_at);
    const nowMs = Date.now();
    if (!Number.isFinite(lastSeenMs) || nowMs - lastSeenMs > LAST_SEEN_TOUCH_INTERVAL_MS) {
      await this.authRepo.touchSessionLastSeen(sessionRow.session_id, new Date(nowMs).toISOString());
    }

    const csrfToken = await createCsrfToken(sessionRow.session_id, this.csrfSecret);
    return {
      sessionId: sessionRow.session_id,
      csrfToken,
      expiresAt: sessionRow.expires_at,
      clientType: sessionRow.client_type,
      user: {
        id: sessionRow.user_id,
        username: sessionRow.username,
        fullName: sessionRow.full_name,
        role: sessionRow.role,
        isActive: sessionRow.is_active === 1,
        createdAt: sessionRow.user_created_at,
      },
    };
  }

  async listUserSessions(
    userId: string,
    currentSessionId: string
  ): Promise<Array<UserSessionRecord & { isCurrent: boolean }>> {
    const rows = await this.authRepo.listActiveSessionsForUser(userId);
    return rows.map((row) => ({
      ...row,
      isCurrent: row.id === currentSessionId,
    }));
  }

  async revokeOwnedSession(userId: string, targetSessionId: string): Promise<void> {
    const revoked = await this.authRepo.revokeOwnedSession(targetSessionId, userId);
    if (!revoked) {
      throw new NotFoundError('Active session not found');
    }
    await this.authRepo.writeAuditLog({
      actorUserId: userId,
      action: 'SESSION_REVOKED',
      entityType: 'session',
      entityId: targetSessionId,
      summary: 'Revoked active device session',
    });
  }

  async logout(sessionId: string, userId: string): Promise<void> {
    await this.authRepo.revokeSession(sessionId);
    await this.authRepo.writeAuditLog({
      actorUserId: userId,
      action: 'LOGOUT',
      entityType: 'session',
      entityId: sessionId,
      summary: 'User signed out',
    });
  }

  async changePassword(input: {
    userId: string;
    currentSessionId: string;
    currentPassword: string;
    newPassword: string;
  }): Promise<void> {
    const userRow = await this.authRepo.findUserById(input.userId);
    if (!userRow) {
      throw new NotFoundError('User account not found');
    }

    const valid = await verifyPassword(
      input.currentPassword,
      userRow.password_hash,
      userRow.password_salt,
      userRow.hash_iterations
    );

    if (!valid) {
      throw new UnauthorizedError('Current password is incorrect');
    }

    if (input.currentPassword === input.newPassword) {
      throw new ValidationError('New password must be different from your current password');
    }

    const { hash, salt, iterations } = await hashPassword(input.newPassword);
    await this.authRepo.updateUserPassword(userRow.id, hash, salt, iterations);
    await this.authRepo.revokeAllSessionsForUser(userRow.id, input.currentSessionId);

    await this.authRepo.writeAuditLog({
      actorUserId: userRow.id,
      action: 'PASSWORD_CHANGED',
      entityType: 'user',
      entityId: userRow.id,
      summary: `Password changed for ${userRow.username}`,
    });
  }

  async listUsers(): Promise<PublicUser[]> {
    return this.authRepo.listUsers();
  }

  async listAuditLogs(limit = 50): Promise<AuditLogRecord[]> {
    return this.authRepo.listAuditLogs(limit);
  }

  async createStaffUser(
    actorUserId: string,
    input: { username: string; fullName: string; password: string; role: UserRole }
  ): Promise<PublicUser> {
    const normalizedUsername = input.username.trim().toLowerCase();
    const { hash, salt, iterations } = await hashPassword(input.password);
    const user = await this.authRepo.createUser({
      id: crypto.randomUUID(),
      username: normalizedUsername,
      fullName: input.fullName.trim(),
      role: input.role,
      passwordHash: hash,
      passwordSalt: salt,
      hashIterations: iterations,
    });

    await this.authRepo.writeAuditLog({
      actorUserId,
      action: 'USER_CREATED',
      entityType: 'user',
      entityId: user.id,
      summary: `Created ${user.role} account (${user.username})`,
    });

    return user;
  }

  async updateStaffUser(
    actorUserId: string,
    targetUserId: string,
    updates: { fullName?: string; isActive?: boolean; resetPassword?: string }
  ): Promise<PublicUser> {
    const target = await this.authRepo.findUserById(targetUserId);
    if (!target) {
      throw new NotFoundError('User account not found');
    }

    if (target.id === actorUserId && updates.isActive === false) {
      throw new ValidationError('You cannot deactivate your own currently signed-in account');
    }

    if (updates.fullName !== undefined || updates.isActive !== undefined) {
      await this.authRepo.updateUserStatusAndName(targetUserId, {
        fullName: updates.fullName?.trim(),
        isActive: updates.isActive,
      });
    }

    if (updates.isActive === false) {
      await this.authRepo.revokeAllSessionsForUser(targetUserId);
    }

    if (updates.resetPassword) {
      const { hash, salt, iterations } = await hashPassword(updates.resetPassword);
      await this.authRepo.updateUserPassword(targetUserId, hash, salt, iterations);
      await this.authRepo.revokeAllSessionsForUser(targetUserId);
    }

    await this.authRepo.writeAuditLog({
      actorUserId,
      action: 'USER_UPDATED',
      entityType: 'user',
      entityId: targetUserId,
      summary: `Updated account ${target.username}`,
    });

    const refreshed = await this.authRepo.findUserById(targetUserId);
    if (!refreshed) {
      throw new NotFoundError('User account not found');
    }

    return {
      id: refreshed.id,
      username: refreshed.username,
      fullName: refreshed.full_name,
      role: refreshed.role,
      isActive: refreshed.is_active === 1,
      createdAt: refreshed.created_at,
    };
  }

  private async createAuthenticatedSession(
    user: PublicUser,
    options?: { clientType?: SessionClientType; deviceLabel?: string }
  ): Promise<AuthSessionResult> {
    const sessionToken = generateSessionToken();
    const tokenHash = await sha256Base64Url(sessionToken);
    const sessionId = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();
    const clientType = options?.clientType ?? 'web';
    const deviceLabel = (options?.deviceLabel ?? '').trim().slice(0, 60);

    await this.authRepo.createSession({
      id: sessionId,
      tokenHash,
      userId: user.id,
      expiresAt,
      clientType,
      deviceLabel,
    });

    const csrfToken = await createCsrfToken(sessionId, this.csrfSecret);
    return { user, sessionId, sessionToken, csrfToken, expiresAt, clientType };
  }

  private async assertNotRateLimited(rateKey: string): Promise<void> {
    const row = await this.authRepo.getRateLimit(rateKey);
    if (!row?.blocked_until) {
      return;
    }

    const blockedUntilMs = Date.parse(row.blocked_until);
    const nowMs = Date.now();
    if (blockedUntilMs > nowMs) {
      const retryAfter = Math.max(1, Math.ceil((blockedUntilMs - nowMs) / 1000));
      throw new RateLimitError(
        'Too many failed login attempts. Please wait 15 minutes before trying again.',
        retryAfter
      );
    }
  }

  private async recordFailedAttempt(
    rateKey: string,
    maxAttempts: number = MAX_LOGIN_ATTEMPTS
  ): Promise<void> {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const existing = await this.authRepo.getRateLimit(rateKey);

    if (!existing || nowMs - Date.parse(existing.window_started_at) > RATE_WINDOW_MS) {
      await this.authRepo.upsertRateLimit({
        rate_key: rateKey,
        failed_count: 1,
        window_started_at: nowIso,
        blocked_until: null,
      });
      return;
    }

    const nextCount = existing.failed_count + 1;
    const blockedUntil =
      nextCount >= maxAttempts
        ? new Date(nowMs + RATE_WINDOW_MS).toISOString()
        : null;

    await this.authRepo.upsertRateLimit({
      rate_key: rateKey,
      failed_count: nextCount,
      window_started_at: existing.window_started_at,
      blocked_until: blockedUntil,
    });
  }
}
