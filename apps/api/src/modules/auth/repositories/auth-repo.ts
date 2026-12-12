import { and, eq, gt, isNull } from "drizzle-orm";

import type { Executor } from "@/infrastructure/database/client.js";
import { branches } from "../../branches/schema/branches.js";
import { users } from "../../users/schema/users.js";
import type { AuthRepo, NewSession } from "../interfaces/auth-repo.js";
import { authSessions } from "../schema/auth.js";

export class DrizzleAuthRepo implements AuthRepo {
  constructor(private readonly conn: Executor) {}

  async findCredentials(userName: string) {
    const [credentials] = await this.conn
      .select({
        userId: users.id,
        role: users.role,
        active: users.active,
        passwordHash: users.passwordHash,
      })
      .from(users)
      .where(eq(users.userName, userName));
    return credentials;
  }

  async setPasswordHash(userId: string, passwordHash: string) {
    await this.conn.update(users).set({ passwordHash }).where(eq(users.id, userId));
  }

  async createSession(session: NewSession) {
    await this.conn.insert(authSessions).values({
      userId: session.userId,
      sessionTokenHash: session.tokenHash,
      expiresAt: session.expiresAt,
      ipAddress: session.ipAddress,
      userAgent: session.userAgent,
    });
  }

  async findLiveSession(tokenHash: string, now: Date) {
    const [session] = await this.conn
      .select({
        sessionId: authSessions.id,
        userId: users.id,
        userName: users.userName,
        role: users.role,
        branchId: users.branchId,
        expiresAt: authSessions.expiresAt,
        lastUsedAt: authSessions.lastUsedAt,
      })
      .from(authSessions)
      .innerJoin(users, eq(authSessions.userId, users.id))
      .where(
        and(
          eq(authSessions.sessionTokenHash, tokenHash),
          isNull(authSessions.revokedAt),
          gt(authSessions.expiresAt, now),
          eq(users.active, true),
        ),
      );
    return session;
  }

  async touchSession(sessionId: string, now: Date, renewedExpiresAt?: Date) {
    await this.conn
      .update(authSessions)
      .set(
        renewedExpiresAt ? { lastUsedAt: now, expiresAt: renewedExpiresAt } : { lastUsedAt: now },
      )
      .where(and(eq(authSessions.id, sessionId), isNull(authSessions.revokedAt)));
  }

  async revokeSession(tokenHash: string, now: Date) {
    await this.conn
      .update(authSessions)
      .set({ revokedAt: now })
      .where(and(eq(authSessions.sessionTokenHash, tokenHash), isNull(authSessions.revokedAt)));
  }

  async findActiveProfile(userId: string) {
    const [user] = await this.conn
      .select({
        id: users.id,
        userName: users.userName,
        firstName: users.firstName,
        lastName: users.lastName,
        role: users.role,
        branch: { id: branches.id, name: branches.name },
        active: users.active,
        createdAt: users.createdAt,
      })
      .from(users)
      .leftJoin(branches, eq(users.branchId, branches.id))
      .where(and(eq(users.id, userId), eq(users.active, true)));
    return user;
  }
}
