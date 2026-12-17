import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';

export interface AdminJwtPayload {
  sub: string;
  username: string;
  role: 'admin';
}

export interface ParticipantJwtPayload {
  sub: string;
  eventSlug: string;
  role: 'participant';
}

export const ADMIN_COOKIE_NAME = 'ss_admin_token';
export const PARTICIPANT_COOKIE_NAME = 'ss_participant_token';

export function signAdminToken(payload: AdminJwtPayload): string {
  return jwt.sign(payload, config.jwtSecret, { expiresIn: '12h' });
}

export function signParticipantToken(payload: ParticipantJwtPayload): string {
  return jwt.sign(payload, config.jwtSecret, { expiresIn: '24h' });
}

export function getCookieOptions(maxAgeMs: number) {
  return {
    httpOnly: true,
    secure: config.isProd,
    sameSite: config.isProd ? ('none' as const) : ('lax' as const),
    maxAge: maxAgeMs,
    path: '/',
  };
}

export function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  const token = req.cookies?.[ADMIN_COOKIE_NAME];
  if (!token) {
    res.status(401).json({ success: false, error: 'Admin authentication required' });
    return;
  }
  try {
    const decoded = jwt.verify(token, config.jwtSecret) as AdminJwtPayload;
    if (decoded.role !== 'admin') {
      res.status(403).json({ success: false, error: 'Forbidden' });
      return;
    }
    (req as Request & { admin: AdminJwtPayload }).admin = decoded;
    next();
  } catch {
    res.status(401).json({ success: false, error: 'Invalid or expired admin session' });
  }
}

export function requireParticipantAuth(req: Request, res: Response, next: NextFunction): void {
  const token = req.cookies?.[PARTICIPANT_COOKIE_NAME];
  if (!token) {
    res.status(401).json({ success: false, error: 'Participant verification required' });
    return;
  }
  try {
    const decoded = jwt.verify(token, config.jwtSecret) as ParticipantJwtPayload;
    if (decoded.role !== 'participant') {
      res.status(403).json({ success: false, error: 'Forbidden' });
      return;
    }
    (req as Request & { participantAuth: ParticipantJwtPayload }).participantAuth = decoded;
    next();
  } catch {
    res.status(401).json({ success: false, error: 'Invalid or expired participant session' });
  }
}
