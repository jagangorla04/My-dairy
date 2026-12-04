export type UserRole = 'owner' | 'manager';

export interface AuthUser {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
}

export interface MobileAuthSessionResponse {
  user: AuthUser;
  sessionToken?: string;
  csrfToken: string;
  expiresAt?: string;
  sessionId?: string;
}

export interface UserSessionInfo {
  id: string;
  clientType: 'web' | 'mobile';
  deviceLabel: string;
  expiresAt: string;
  lastSeenAt: string;
  createdAt: string;
  isCurrent: boolean;
}

export interface AuthErrorInfo {
  message: string;
  code?: string;
  status?: number;
}
