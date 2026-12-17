import { Router } from 'express';
import { z } from 'zod';
import { DbService } from '../services/dbService.js';
import {
  ADMIN_COOKIE_NAME,
  getCookieOptions,
  requireAdminAuth,
  signAdminToken,
} from '../middleware/auth.js';
import { adminLoginLimiter } from '../middleware/rateLimiter.js';
import { hashPassword, verifyPassword } from '../utils/crypto.js';

const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Username or email is required'),
  password: z.string().min(1, 'Password is required'),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8, 'New password must be at least 8 characters'),
});

const updateEventSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(60)
    .regex(/^[a-z0-9-]+$/, 'Slug must be lowercase alphanumeric with hyphens')
    .optional(),
  welcomeMessage: z.string().trim().min(1).max(500).optional(),
  adminWhatsappNumber: z.string().trim().max(20).optional(),
  isActive: z.boolean().optional(),
});

export function createAdminAuthRoutes(db: DbService): Router {
  const router = Router();

  router.post('/login', adminLoginLimiter, async (req, res, next) => {
    try {
      const { identifier, password } = loginSchema.parse(req.body);
      const admin = await db.getAdmin();
      if (!admin) {
        res.status(500).json({ success: false, error: 'Admin account not initialized' });
        return;
      }

      const matchesIdentifier =
        admin.username.toLowerCase() === identifier.toLowerCase() ||
        admin.email.toLowerCase() === identifier.toLowerCase();

      const validPassword = matchesIdentifier
        ? await verifyPassword(password, admin.passwordHash)
        : false;

      if (!matchesIdentifier || !validPassword) {
        res.status(401).json({ success: false, error: 'Invalid credentials' });
        return;
      }

      const token = signAdminToken({
        sub: admin.id,
        username: admin.username,
        role: 'admin',
      });

      res.cookie(ADMIN_COOKIE_NAME, token, getCookieOptions(12 * 60 * 60 * 1000));
      await db.addAuditLog('ADMIN_LOGIN', admin.username, {});

      res.json({
        success: true,
        admin: {
          id: admin.id,
          username: admin.username,
          email: admin.email,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/logout', (_req, res) => {
    res.clearCookie(ADMIN_COOKIE_NAME, { path: '/' });
    res.json({ success: true, message: 'Logged out successfully' });
  });

  router.get('/me', requireAdminAuth, async (_req, res, next) => {
    try {
      const admin = await db.getAdmin();
      if (!admin) {
        res.status(404).json({ success: false, error: 'Admin not found' });
        return;
      }
      res.json({
        success: true,
        admin: {
          id: admin.id,
          username: admin.username,
          email: admin.email,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/change-password', requireAdminAuth, async (req, res, next) => {
    try {
      const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
      const admin = await db.getAdmin();
      if (!admin) {
        res.status(404).json({ success: false, error: 'Admin not found' });
        return;
      }
      const valid = await verifyPassword(currentPassword, admin.passwordHash);
      if (!valid) {
        res.status(400).json({ success: false, error: 'Current password is incorrect' });
        return;
      }
      admin.passwordHash = await hashPassword(newPassword);
      admin.updatedAt = new Date().toISOString();
      await db.saveAdmin(admin);
      await db.addAuditLog('ADMIN_PASSWORD_CHANGED', admin.username, {});
      res.json({ success: true, message: 'Password updated successfully' });
    } catch (err) {
      next(err);
    }
  });

  router.get('/dashboard', requireAdminAuth, async (_req, res, next) => {
    try {
      const [event, participants, assignments, logs] = await Promise.all([
        db.getEvent(),
        db.getParticipants(),
        db.getAssignments(),
        db.getAuditLogs(),
      ]);

      const activeParticipants = participants.filter((p) => p.isActive);
      const scratchedCards = participants.filter((p) => p.scratchStatus === 'completed').length;
      const pendingScratches = activeParticipants.filter(
        (p) => p.scratchStatus === 'pending'
      ).length;
      const giftsSubmitted = participants.filter((p) => p.giftStatus === 'submitted').length;
      const giftsPending = activeParticipants.filter((p) => p.giftStatus === 'pending').length;
      const giftsReceived = participants.filter((p) => p.giftStatus === 'received').length;
      const invitationsSent = participants.filter(
        (p) => p.invitationStatus === 'marked_as_sent'
      ).length;

      res.json({
        success: true,
        event,
        stats: {
          totalParticipants: participants.length,
          activeParticipants: activeParticipants.length,
          totalAssignments: assignments.length,
          scratchedCards,
          pendingScratches,
          giftsSubmitted,
          giftsPending,
          giftsReceived,
          invitationsSent,
        },
        recentActivity: logs.slice(0, 15),
      });
    } catch (err) {
      next(err);
    }
  });

  router.put('/event', requireAdminAuth, async (req, res, next) => {
    try {
      const updates = updateEventSchema.parse(req.body);
      const event = await db.getEvent();
      const updated = {
        ...event,
        ...updates,
        updatedAt: new Date().toISOString(),
      };
      await db.saveEvent(updated);
      await db.addAuditLog('EVENT_UPDATED', 'admin', updates);
      res.json({ success: true, event: updated });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
