import { Request, Response, NextFunction } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import { verifySessionToken } from '../services/cryptoService.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';
import { eq } from 'drizzle-orm';

export interface AuthenticatedUser {
  id: number;
  uid: string | null;
  email: string;
  fullName: string;
  role: string;
  organizationName: string | null;
  isDemo: boolean;
}

export interface AuthRequest extends Request {
  user?: AuthenticatedUser;
}

async function resolveUserFromToken(token: string): Promise<AuthenticatedUser | null> {
  // 1. Check TrustChain HMAC session token
  const session = verifySessionToken(token);
  if (session) {
    const found = await db.select().from(users).where(eq(users.id, session.userId)).limit(1);
    if (found.length > 0 && found[0].isActive) {
      return {
        id: found[0].id,
        uid: found[0].uid,
        email: found[0].email,
        fullName: found[0].fullName,
        role: found[0].role,
        organizationName: found[0].organizationName,
        isDemo: found[0].isDemo,
      };
    }
  }

  // 2. Check Firebase ID Token
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (decoded && decoded.email) {
      const result = await db
        .insert(users)
        .values({
          uid: decoded.uid,
          email: decoded.email,
          fullName: decoded.name || decoded.email.split('@')[0],
          role: 'student',
          isActive: true,
          isDemo: false,
        })
        .onConflictDoUpdate({
          target: users.email,
          set: {
            uid: decoded.uid,
            updatedAt: new Date(),
          },
        })
        .returning();

      const u = result[0];
      if (!u.isActive) return null;
      return {
        id: u.id,
        uid: u.uid,
        email: u.email,
        fullName: u.fullName,
        role: u.role,
        organizationName: u.organizationName,
        isDemo: u.isDemo,
      };
    }
  } catch {
    // Not a valid Firebase ID token
  }

  return null;
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Missing Bearer token.' });
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Empty token.' });
  }

  try {
    const user = await resolveUserFromToken(token);
    if (!user) {
      return res.status(401).json({ error: 'Invalid or expired authentication token.' });
    }
    req.user = user;
    next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    return res.status(401).json({ error: 'Authentication verification failed.' });
  }
};

export const optionalAuth = async (req: AuthRequest, _res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) {
      try {
        const user = await resolveUserFromToken(token);
        if (user) req.user = user;
      } catch {
        // Ignore optional auth failure
      }
    }
  }
  next();
};

export const requireRole = (...allowedRoles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
      });
    }
    next();
  };
};
