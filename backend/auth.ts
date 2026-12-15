import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import { Session, User } from './models/index.ts';
import { mapDoc } from './mapDoc.ts';

export interface AuthUser {
  id: string;
  email: string;
  role: 'customer' | 'pharmacy' | 'admin';
  full_name: string;
  phone: string;
  address: string;
  area?: string;
  city: string;
  state?: string;
  country?: string;
  pin_code?: string;
  resolved_address?: string;
  lat: number | null;
  lng: number | null;
  preferred_radius_km: number;
  allergies: string;
  status: 'active' | 'suspended';
  must_change_password?: boolean;
  mfa_enabled?: boolean;
  created_at: string;
}

export interface AuthedRequest extends Request {
  user?: AuthUser;
  tokenHash?: string;
}

const USER_PUBLIC_FIELDS =
  'email role full_name phone address area city state country pin_code resolved_address lat lng preferred_radius_km allergies status must_change_password mfa_enabled created_at';

export function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

export function verifyPassword(password: string, storedHash: string, salt: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(storedHash, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function createSession(userId: string, role: string): Promise<string> {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 1000 * 60 * 60 * 24 * 7);

  await Session.create({
    _id: tokenHash,
    user_id: userId,
    role,
    created_at: now.toISOString(),
    expires_at: expiresAt.toISOString(),
  });

  return rawToken;
}

export async function revokeSession(tokenHash: string): Promise<void> {
  await Session.findByIdAndDelete(tokenHash);
}

export async function getAdminSetupState(): Promise<{
  hasEnvPasscode: boolean;
  isClaimed: boolean;
  requiresSetup: boolean;
}> {
  const envPass = (process.env.ADMIN_PASSCODE || '').trim();
  const hasEnvPasscode = envPass.length > 0;
  const adminRow = await User.findOne({ role: 'admin' }).select('_id').lean();
  const isClaimed = Boolean(adminRow);
  return {
    hasEnvPasscode,
    isClaimed,
    requiresSetup: !hasEnvPasscode && !isClaimed,
  };
}

export function verifyEnvPasscode(candidate: string): boolean {
  const envPass = (process.env.ADMIN_PASSCODE || '').trim();
  if (!envPass) return false;
  const a = Buffer.from(candidate);
  const b = Buffer.from(envPass);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function attachAuthUser(
  req: AuthedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    next();
    return;
  }
  const tokenHash = hashToken(token);
  const session = await Session.findById(tokenHash).lean();
  if (!session) {
    next();
    return;
  }

  const userRow = await User.findById(session.user_id).select(USER_PUBLIC_FIELDS).lean();
  if (!userRow) {
    next();
    return;
  }

  if (new Date(session.expires_at).getTime() <= Date.now() || userRow.status !== 'active') {
    await revokeSession(tokenHash);
    next();
    return;
  }

  req.user = mapDoc(userRow as Record<string, unknown>) as AuthUser;
  req.tokenHash = tokenHash;
  next();
}

export function requireAuth(roles?: Array<'customer' | 'pharmacy' | 'admin'>) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return;
    }
    if (roles && !roles.includes(req.user.role)) {
      res.status(403).json({ error: `Access denied. Required role: ${roles.join(' or ')}.` });
      return;
    }
    next();
  };
}