import type { UserProfile, UserRole } from "../../users/entities/user.js";
import type { Session } from "../entities/session.js";

/** What signing in needs to know about a user. */
export type Credentials = {
  userId: string;
  role: UserRole;
  active: boolean;
  passwordHash: string;
};

export type NewSession = {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  ipAddress: string | null;
  userAgent: string | null;
};

export interface AuthRepo {
  findCredentials(userName: string): Promise<Credentials | undefined>;
  setPasswordHash(userId: string, passwordHash: string): Promise<void>;
  createSession(session: NewSession): Promise<void>;
  /** The session with this token hash, if it is not revoked or expired and its user is active. */
  findLiveSession(tokenHash: string, now: Date): Promise<Session | undefined>;
  touchSession(sessionId: string, now: Date, renewedExpiresAt?: Date): Promise<void>;
  revokeSession(tokenHash: string, now: Date): Promise<void>;
  /** The user's profile, if they are active. */
  findActiveProfile(userId: string): Promise<UserProfile | undefined>;
}
