import { Router } from 'express';
import { z } from 'zod';
import { DbService } from '../services/dbService.js';
import {
  getCookieOptions,
  PARTICIPANT_COOKIE_NAME,
  requireParticipantAuth,
  signParticipantToken,
  type ParticipantJwtPayload,
} from '../middleware/auth.js';
import { pinVerifyLimiter, publicApiLimiter } from '../middleware/rateLimiter.js';
import { normalizeName, verifyPin } from '../utils/crypto.js';

const verifySchema = z.object({
  participantId: z.string().min(1),
  pin: z.string().regex(/^\d{6}$/, 'PIN must be a 6-digit number'),
});

const MAX_PIN_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

function levenshtein(a: string, b: string): number {
  const dp: number[][] = Array.from({ length: a.length + 1 }, () =>
    Array(b.length + 1).fill(0)
  );
  for (let i = 0; i <= a.length; i++) dp[i][0] = i;
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[a.length][b.length];
}

export function createPublicRoutes(db: DbService): Router {
  const router = Router();
  router.use(publicApiLimiter);

  router.get('/events/:slug', async (req, res, next) => {
    try {
      const event = await db.getEvent();
      if (event.slug !== req.params.slug) {
        res.status(404).json({ success: false, error: 'Event not found' });
        return;
      }
      res.json({
        success: true,
        event: {
          slug: event.slug,
          name: event.name,
          welcomeMessage: event.welcomeMessage,
          isActive: event.isActive,
          assignmentsGenerated: event.assignmentsGenerated,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/events/:slug/participants/search', async (req, res, next) => {
    try {
      const event = await db.getEvent();
      if (event.slug !== req.params.slug || !event.isActive) {
        res.status(404).json({ success: false, error: 'Event not found or closed' });
        return;
      }

      const rawQuery = String(req.query.q ?? '');
      const query = normalizeName(rawQuery);
      if (!query) {
        res.json({ success: true, found: false, matches: [], suggestions: [] });
        return;
      }

      const participants = (await db.getParticipants()).filter((p) => p.isActive);
      const matches = participants
        .filter((p) => p.normalizedName.includes(query))
        .slice(0, 10)
        .map((p) => ({ id: p.id, name: p.name }));

      if (matches.length > 0) {
        res.json({ success: true, found: true, matches, suggestions: [] });
        return;
      }

      // Fuzzy suggestions when no substring match is found
      const scored = participants
        .map((p) => {
          const firstToken = p.normalizedName.split(' ')[0] || p.normalizedName;
          const dist = Math.min(
            levenshtein(query, p.normalizedName),
            levenshtein(query, firstToken)
          );
          return { id: p.id, name: p.name, dist };
        })
        .filter((item) => item.dist <= Math.max(3, Math.floor(query.length / 2)))
        .sort((a, b) => a.dist - b.dist)
        .slice(0, 5)
        .map(({ id, name }) => ({ id, name }));

      res.json({
        success: true,
        found: false,
        matches: [],
        suggestions: scored,
        message:
          scored.length > 0
            ? 'Your name is not in our participant list! Did you mean one of these?'
            : 'No matching participant found. Please contact your event administrator.',
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/events/:slug/verify', pinVerifyLimiter, async (req, res, next) => {
    try {
      const event = await db.getEvent();
      if (event.slug !== req.params.slug || !event.isActive) {
        res.status(404).json({ success: false, error: 'Event not found or closed' });
        return;
      }

      const { participantId, pin } = verifySchema.parse(req.body);
      const participants = await db.getParticipants();
      const idx = participants.findIndex((p) => p.id === participantId && p.isActive);

      if (idx === -1) {
        res.status(401).json({ success: false, error: 'Invalid participant or PIN' });
        return;
      }

      const participant = participants[idx];
      if (
        participant.pinLockedUntil &&
        new Date(participant.pinLockedUntil).getTime() > Date.now()
      ) {
        res.status(429).json({
          success: false,
          error:
            'Too many incorrect PIN attempts. Your account is temporarily locked. Please try again later.',
        });
        return;
      }

      const isValid = await verifyPin(pin, participant.pinHash);
      if (!isValid) {
        const attempts = (participant.failedPinAttempts || 0) + 1;
        participants[idx].failedPinAttempts = attempts;
        if (attempts >= MAX_PIN_ATTEMPTS) {
          participants[idx].pinLockedUntil = new Date(
            Date.now() + LOCKOUT_MINUTES * 60 * 1000
          ).toISOString();
        }
        participants[idx].updatedAt = new Date().toISOString();
        await db.saveParticipants(participants);

        res.status(401).json({
          success: false,
          error:
            attempts >= MAX_PIN_ATTEMPTS
              ? `Incorrect PIN. Account locked for ${LOCKOUT_MINUTES} minutes.`
              : 'Incorrect PIN. Please try again.',
        });
        return;
      }

      // Reset lockout on success
      participants[idx].failedPinAttempts = 0;
      participants[idx].pinLockedUntil = null;
      participants[idx].updatedAt = new Date().toISOString();
      await db.saveParticipants(participants);

      const token = signParticipantToken({
        sub: participant.id,
        eventSlug: event.slug,
        role: 'participant',
      });

      res.cookie(
        PARTICIPANT_COOKIE_NAME,
        token,
        getCookieOptions(24 * 60 * 60 * 1000)
      );

      res.json({
        success: true,
        participant: {
          id: participant.id,
          name: participant.name,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/my-assignment', requireParticipantAuth, async (req, res, next) => {
    try {
      const auth = (req as unknown as { participantAuth: ParticipantJwtPayload })
        .participantAuth;
      const [participants, assignments, event] = await Promise.all([
        db.getParticipants(),
        db.getAssignments(),
        db.getEvent(),
      ]);

      const participant = participants.find((p) => p.id === auth.sub && p.isActive);
      if (!participant) {
        res.status(404).json({ success: false, error: 'Participant not found' });
        return;
      }

      const assignment = assignments.find((a) => a.giverId === participant.id);
      const receiver = assignment
        ? participants.find((p) => p.id === assignment.receiverId)
        : null;

      res.json({
        success: true,
        event: {
          name: event.name,
          slug: event.slug,
          assignmentsGenerated: event.assignmentsGenerated,
        },
        participant: {
          id: participant.id,
          name: participant.name,
          scratchStatus: participant.scratchStatus,
          revealedAt: participant.revealedAt,
          giftStatus: participant.giftStatus,
          giftSubmittedAt: participant.giftSubmittedAt,
          assignedToName:
            participant.scratchStatus === 'completed' && receiver
              ? receiver.name
              : null,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/my-assignment/reveal',
    requireParticipantAuth,
    async (req, res, next) => {
      try {
        const auth = (req as unknown as { participantAuth: ParticipantJwtPayload })
          .participantAuth;
        const [participants, assignments] = await Promise.all([
          db.getParticipants(),
          db.getAssignments(),
        ]);

        const idx = participants.findIndex(
          (p) => p.id === auth.sub && p.isActive
        );
        if (idx === -1) {
          res.status(404).json({ success: false, error: 'Participant not found' });
          return;
        }

        const participant = participants[idx];
        const assignment = assignments.find((a) => a.giverId === participant.id);
        if (!assignment) {
          res.status(400).json({
            success: false,
            error: 'Assignments have not been generated yet.',
          });
          return;
        }

        const receiver = participants.find((p) => p.id === assignment.receiverId);
        if (!receiver) {
          res.status(500).json({ success: false, error: 'Assigned recipient not found' });
          return;
        }

        if (participant.scratchStatus === 'completed') {
          res.json({
            success: true,
            alreadyRevealed: true,
            assignedToName: receiver.name,
            revealedAt: participant.revealedAt,
          });
          return;
        }

        const now = new Date().toISOString();
        participants[idx].scratchStatus = 'completed';
        participants[idx].revealedAt = now;
        participants[idx].updatedAt = now;
        await db.saveParticipants(participants);

        res.json({
          success: true,
          alreadyRevealed: false,
          assignedToName: receiver.name,
          revealedAt: now,
        });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post('/my-gift/submit', requireParticipantAuth, async (req, res, next) => {
    try {
      const auth = (req as unknown as { participantAuth: ParticipantJwtPayload })
        .participantAuth;
      const participants = await db.getParticipants();
      const idx = participants.findIndex((p) => p.id === auth.sub && p.isActive);
      if (idx === -1) {
        res.status(404).json({ success: false, error: 'Participant not found' });
        return;
      }

      const participant = participants[idx];
      if (participant.scratchStatus !== 'completed') {
        res.status(400).json({
          success: false,
          error: 'Please reveal your Secret Santa match before submitting a gift.',
        });
        return;
      }

      if (participant.giftStatus !== 'pending') {
        res.status(409).json({
          success: false,
          error: 'Gift has already been marked as submitted.',
        });
        return;
      }

      const now = new Date().toISOString();
      participants[idx].giftStatus = 'submitted';
      participants[idx].giftSubmittedAt = now;
      participants[idx].updatedAt = now;
      await db.saveParticipants(participants);

      res.json({
        success: true,
        message: 'Gift marked as submitted!',
        giftStatus: 'submitted',
        giftSubmittedAt: now,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/logout', (_req, res) => {
    res.clearCookie(PARTICIPANT_COOKIE_NAME, { path: '/' });
    res.json({ success: true });
  });

  return router;
}
