import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { and, eq, gt } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { authSessions, users } from '../db/schema.ts';

export type UserRecord = typeof users.$inferSelect;

export interface AuthRequest extends Request {
  dbUser?: UserRecord;
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

async function resolveBearerUser(req: Request): Promise<UserRecord | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;

  // 1. Check custom scrypt/Bearer session token in PostgreSQL
  if (token.startsWith('cfs_')) {
    const tokenHash = hashToken(token);
    const now = new Date();
    const sessionRows = await db
      .select({ user: users })
      .from(authSessions)
      .innerJoin(users, eq(authSessions.userId, users.id))
      .where(and(eq(authSessions.tokenHash, tokenHash), gt(authSessions.expiresAt, now)))
      .limit(1);
    return sessionRows[0]?.user ?? null;
  }

  // 2. Verify Firebase ID Token
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const existing = await db
      .select()
      .from(users)
      .where(eq(users.uid, decoded.uid))
      .limit(1);
    if (existing[0]) return existing[0];

    const email = decoded.email ?? `${decoded.uid}@campusfind.local`;
    const fullName = decoded.name || email.split('@')[0] || 'Campus User';

    const existingByEmail = await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    if (existingByEmail[0]) {
      const [updated] = await db
        .update(users)
        .set({ uid: decoded.uid, fullName, updatedAt: new Date() })
        .where(eq(users.id, existingByEmail[0].id))
        .returning();
      return updated;
    }

    const adminCountRows = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.role, 'admin'))
      .limit(1);
    const shouldBeAdmin =
      email.toLowerCase() === 'maheshbhoomika8@gmail.com' || adminCountRows.length === 0;

    const [created] = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email,
        fullName,
        role: shouldBeAdmin ? 'admin' : 'student',
        badges: ['campus_member'],
        recoveryPoints: 10,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, fullName, updatedAt: new Date() },
      })
      .returning();
    return created;
  } catch {
    return null;
  }
}

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const user = await resolveBearerUser(req);
    if (user) req.dbUser = user;
  } catch {
    // Non-fatal for optional auth routes
  }
  next();
};

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const user = await resolveBearerUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return;
    }
    req.dbUser = user;
    next();
  } catch (error) {
    console.error('Auth verification error:', error);
    res.status(401).json({ error: 'Invalid or expired authentication session.' });
  }
};

export const requireStaffOrAdmin = (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): void => {
  if (!req.dbUser || (req.dbUser.role !== 'staff' && req.dbUser.role !== 'admin')) {
    res.status(403).json({ error: 'Staff or administrator permissions required.' });
    return;
  }
  next();
};

export const requireAdmin = (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): void => {
  if (!req.dbUser || req.dbUser.role !== 'admin') {
    res.status(403).json({ error: 'Administrator permissions required.' });
    return;
  }
  next();
};
