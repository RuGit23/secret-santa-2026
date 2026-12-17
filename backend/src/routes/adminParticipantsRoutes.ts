import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { DbService } from '../services/dbService.js';
import { requireAdminAuth } from '../middleware/auth.js';
import { config } from '../config.js';
import {
  decryptPin,
  encryptPin,
  generateRandomPin,
  hashPin,
  normalizeName,
  normalizePhone,
} from '../utils/crypto.js';
import type { InvitationStatus, Participant } from '../types/index.js';

const participantCreateSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  mobile: z
    .string()
    .trim()
    .min(7, 'Valid mobile number with country code is required')
    .max(20),
  isActive: z.boolean().optional().default(true),
});

const participantUpdateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  mobile: z.string().trim().min(7).max(20).optional(),
  isActive: z.boolean().optional(),
});

const csvImportSchema = z.object({
  rows: z
    .array(
      z.object({
        name: z.string().trim().min(2).max(80),
        mobile: z.string().trim().min(7).max(20),
      })
    )
    .min(1)
    .max(500),
});

const invitationStatusSchema = z.object({
  status: z.enum(['not_sent', 'whatsapp_opened', 'marked_as_sent']),
});

function sanitizeParticipant(
  p: Participant,
  assignedToName: string | null = null
) {
  return {
    id: p.id,
    name: p.name,
    normalizedName: p.normalizedName,
    mobile: p.mobile,
    isActive: p.isActive,
    scratchStatus: p.scratchStatus,
    revealedAt: p.revealedAt,
    giftStatus: p.giftStatus,
    giftSubmittedAt: p.giftSubmittedAt,
    giftReceivedAt: p.giftReceivedAt,
    invitationStatus: p.invitationStatus,
    assignedToName,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

async function generateUniquePinForList(existing: Participant[]): Promise<string> {
  const existingPlain = new Set<string>();
  for (const p of existing) {
    try {
      existingPlain.add(decryptPin(p.pinEncrypted));
    } catch {
      // Ignore if unreadable
    }
  }
  for (let attempt = 0; attempt < 50; attempt++) {
    const candidate = generateRandomPin();
    if (!existingPlain.has(candidate)) {
      return candidate;
    }
  }
  throw new Error('Unable to generate unique PIN');
}

export function buildWhatsAppTemplate(
  participantName: string,
  eventName: string,
  pin: string,
  publicEventLink: string
): string {
  return `Hello ${participantName}! 🎅

Welcome to ${eventName}! 🎁

Your participant PIN is: ${pin}

Open your Secret Santa link:

${publicEventLink}

Enter your name and PIN to reveal your Secret Santa chit.

Happy Gifting! 🎄`;
}

export function createAdminParticipantsRoutes(db: DbService): Router {
  const router = Router();
  router.use(requireAdminAuth);

  router.get('/', async (_req, res, next) => {
    try {
      const [participants, assignments] = await Promise.all([
        db.getParticipants(),
        db.getAssignments(),
      ]);
      const byId = new Map(participants.map((p) => [p.id, p]));
      const assignmentMap = new Map(
        assignments.map((a) => [a.giverId, byId.get(a.receiverId)?.name ?? null])
      );

      res.json({
        success: true,
        participants: participants.map((p) =>
          sanitizeParticipant(p, assignmentMap.get(p.id) ?? null)
        ),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const [participants, assignments] = await Promise.all([
        db.getParticipants(),
        db.getAssignments(),
      ]);
      const participant = participants.find((p) => p.id === req.params.id);
      if (!participant) {
        res.status(404).json({ success: false, error: 'Participant not found' });
        return;
      }
      const assignment = assignments.find((a) => a.giverId === participant.id);
      const receiver = assignment
        ? participants.find((p) => p.id === assignment.receiverId)?.name ?? null
        : null;
      res.json({
        success: true,
        participant: sanitizeParticipant(participant, receiver),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const { name, mobile, isActive } = participantCreateSchema.parse(req.body);
      const [participants, event] = await Promise.all([
        db.getParticipants(),
        db.getEvent(),
      ]);

      if (event.assignmentsGenerated) {
        res.status(409).json({
          success: false,
          error:
            'Assignments have already been generated. Please reset or regenerate assignments before adding participants.',
        });
        return;
      }

      const normName = normalizeName(name);
      const normMobile = normalizePhone(mobile);
      if (normMobile.length < 7) {
        res.status(400).json({ success: false, error: 'Invalid mobile number' });
        return;
      }

      const duplicate = participants.find(
        (p) => p.normalizedName === normName || p.mobile === normMobile
      );
      if (duplicate) {
        res.status(409).json({
          success: false,
          error: 'A participant with this name or mobile number already exists',
        });
        return;
      }

      const pin = await generateUniquePinForList(participants);
      const [pinHash, pinEncrypted] = await Promise.all([
        hashPin(pin),
        Promise.resolve(encryptPin(pin)),
      ]);

      const now = new Date().toISOString();
      const newParticipant: Participant = {
        id: `p-${crypto.randomUUID().slice(0, 8)}`,
        name: name.trim(),
        normalizedName: normName,
        mobile: normMobile,
        pinHash,
        pinEncrypted,
        isActive,
        scratchStatus: 'pending',
        revealedAt: null,
        giftStatus: 'pending',
        giftSubmittedAt: null,
        giftReceivedAt: null,
        invitationStatus: 'not_sent',
        failedPinAttempts: 0,
        pinLockedUntil: null,
        createdAt: now,
        updatedAt: now,
      };

      participants.push(newParticipant);
      await db.saveParticipants(participants);
      await db.addAuditLog('PARTICIPANT_ADDED', 'admin', {
        participantId: newParticipant.id,
        name: newParticipant.name,
      });

      res.status(201).json({
        success: true,
        participant: sanitizeParticipant(newParticipant),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/import-csv', async (req, res, next) => {
    try {
      const { rows } = csvImportSchema.parse(req.body);
      const [participants, event] = await Promise.all([
        db.getParticipants(),
        db.getEvent(),
      ]);

      if (event.assignmentsGenerated) {
        res.status(409).json({
          success: false,
          error:
            'Assignments have already been generated. Reset assignments before importing participants.',
        });
        return;
      }

      const added: Participant[] = [];
      const skipped: Array<{ name: string; reason: string }> = [];

      for (const row of rows) {
        const normName = normalizeName(row.name);
        const normMobile = normalizePhone(row.mobile);
        if (normMobile.length < 7) {
          skipped.push({ name: row.name, reason: 'Invalid mobile number' });
          continue;
        }
        const dup = participants.find(
          (p) => p.normalizedName === normName || p.mobile === normMobile
        );
        if (dup) {
          skipped.push({ name: row.name, reason: 'Duplicate name or mobile' });
          continue;
        }

        const pin = await generateUniquePinForList(participants);
        const pinHash = await hashPin(pin);
        const pinEncrypted = encryptPin(pin);
        const now = new Date().toISOString();
        const p: Participant = {
          id: `p-${crypto.randomUUID().slice(0, 8)}`,
          name: row.name.trim(),
          normalizedName: normName,
          mobile: normMobile,
          pinHash,
          pinEncrypted,
          isActive: true,
          scratchStatus: 'pending',
          revealedAt: null,
          giftStatus: 'pending',
          giftSubmittedAt: null,
          giftReceivedAt: null,
          invitationStatus: 'not_sent',
          failedPinAttempts: 0,
          pinLockedUntil: null,
          createdAt: now,
          updatedAt: now,
        };
        participants.push(p);
        added.push(p);
      }

      await db.saveParticipants(participants);
      await db.addAuditLog('PARTICIPANTS_CSV_IMPORTED', 'admin', {
        addedCount: added.length,
        skippedCount: skipped.length,
      });

      res.status(201).json({
        success: true,
        addedCount: added.length,
        skipped,
        participants: added.map((p) => sanitizeParticipant(p)),
      });
    } catch (err) {
      next(err);
    }
  });

  router.put('/:id', async (req, res, next) => {
    try {
      const updates = participantUpdateSchema.parse(req.body);
      const [participants, event] = await Promise.all([
        db.getParticipants(),
        db.getEvent(),
      ]);
      const idx = participants.findIndex((p) => p.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ success: false, error: 'Participant not found' });
        return;
      }

      const current = participants[idx];
      if (
        event.assignmentsGenerated &&
        updates.isActive !== undefined &&
        updates.isActive !== current.isActive
      ) {
        res.status(409).json({
          success: false,
          error:
            'Cannot change active status while assignments exist. Regenerate or clear assignments first.',
        });
        return;
      }

      const nextName = updates.name ? updates.name.trim() : current.name;
      const nextNormName = normalizeName(nextName);
      const nextMobile = updates.mobile ? normalizePhone(updates.mobile) : current.mobile;

      const duplicate = participants.find(
        (p) =>
          p.id !== current.id &&
          (p.normalizedName === nextNormName || p.mobile === nextMobile)
      );
      if (duplicate) {
        res.status(409).json({
          success: false,
          error: 'Another participant already uses this name or mobile number',
        });
        return;
      }

      participants[idx] = {
        ...current,
        name: nextName,
        normalizedName: nextNormName,
        mobile: nextMobile,
        isActive: updates.isActive ?? current.isActive,
        updatedAt: new Date().toISOString(),
      };

      await db.saveParticipants(participants);
      await db.addAuditLog('PARTICIPANT_UPDATED', 'admin', {
        participantId: current.id,
      });

      res.json({
        success: true,
        participant: sanitizeParticipant(participants[idx]),
      });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      const [participants, event] = await Promise.all([
        db.getParticipants(),
        db.getEvent(),
      ]);
      if (event.assignmentsGenerated) {
        res.status(409).json({
          success: false,
          error:
            'Cannot delete participants while assignments exist. Clear or regenerate assignments first.',
        });
        return;
      }

      const idx = participants.findIndex((p) => p.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ success: false, error: 'Participant not found' });
        return;
      }

      const [removed] = participants.splice(idx, 1);
      await db.saveParticipants(participants);
      await db.addAuditLog('PARTICIPANT_DELETED', 'admin', {
        participantId: removed.id,
        name: removed.name,
      });

      res.json({ success: true, message: 'Participant deleted' });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/reset-pin', async (req, res, next) => {
    try {
      const participants = await db.getParticipants();
      const idx = participants.findIndex((p) => p.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ success: false, error: 'Participant not found' });
        return;
      }

      const newPin = await generateUniquePinForList(participants);
      participants[idx].pinHash = await hashPin(newPin);
      participants[idx].pinEncrypted = encryptPin(newPin);
      participants[idx].failedPinAttempts = 0;
      participants[idx].pinLockedUntil = null;
      participants[idx].updatedAt = new Date().toISOString();

      await db.saveParticipants(participants);
      await db.addAuditLog('PARTICIPANT_PIN_RESET', 'admin', {
        participantId: participants[idx].id,
      });

      res.json({
        success: true,
        message: 'PIN reset successfully',
        pin: newPin,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/get-invitation', async (req, res, next) => {
    try {
      const [participants, event] = await Promise.all([
        db.getParticipants(),
        db.getEvent(),
      ]);
      const participant = participants.find((p) => p.id === req.params.id);
      if (!participant) {
        res.status(404).json({ success: false, error: 'Participant not found' });
        return;
      }

      const pin = decryptPin(participant.pinEncrypted);
      const baseUrl = config.publicBaseUrl.replace(/\/$/, '');
      const publicEventLink = `${baseUrl}/secret-santa/${event.slug}`;
      const message = buildWhatsAppTemplate(
        participant.name,
        event.name,
        pin,
        publicEventLink
      );
      const normalizedPhone = normalizePhone(participant.mobile);
      const whatsappUrl = `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(
        message
      )}`;

      res.json({
        success: true,
        pin,
        message,
        whatsappUrl,
        normalizedPhone,
      });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id/invitation-status', async (req, res, next) => {
    try {
      const { status } = invitationStatusSchema.parse(req.body);
      const participants = await db.getParticipants();
      const idx = participants.findIndex((p) => p.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ success: false, error: 'Participant not found' });
        return;
      }

      participants[idx].invitationStatus = status as InvitationStatus;
      participants[idx].updatedAt = new Date().toISOString();
      await db.saveParticipants(participants);
      await db.addAuditLog('INVITATION_STATUS_UPDATED', 'admin', {
        participantId: participants[idx].id,
        status,
      });

      res.json({
        success: true,
        participant: sanitizeParticipant(participants[idx]),
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
