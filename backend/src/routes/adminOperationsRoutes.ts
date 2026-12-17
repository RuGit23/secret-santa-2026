import { Router } from 'express';
import { z } from 'zod';
import { DbService } from '../services/dbService.js';
import { requireAdminAuth } from '../middleware/auth.js';
import { generateDerangement, verifyPassword } from '../utils/crypto.js';
import type { Assignment, GiftStatus } from '../types/index.js';

const giftStatusSchema = z.object({
  status: z.enum(['pending', 'submitted', 'received']),
});

const clearDataSchema = z.object({
  password: z.string().min(1, 'Admin password is required to clear all data'),
});

export function createAdminOperationsRoutes(db: DbService): Router {
  const router = Router();
  router.use(requireAdminAuth);

  // Assignments
  router.get('/assignments', async (_req, res, next) => {
    try {
      const [participants, assignments, event] = await Promise.all([
        db.getParticipants(),
        db.getAssignments(),
        db.getEvent(),
      ]);
      const byId = new Map(participants.map((p) => [p.id, p]));

      const rows = assignments.map((a) => {
        const giver = byId.get(a.giverId);
        const receiver = byId.get(a.receiverId);
        return {
          giverId: a.giverId,
          giverName: giver?.name ?? 'Unknown',
          giverMobile: giver?.mobile ?? '',
          receiverId: a.receiverId,
          receiverName: receiver?.name ?? 'Unknown',
          scratchStatus: giver?.scratchStatus ?? 'pending',
          revealedAt: giver?.revealedAt ?? null,
          giftStatus: giver?.giftStatus ?? 'pending',
          giftSubmittedAt: giver?.giftSubmittedAt ?? null,
          giftReceivedAt: giver?.giftReceivedAt ?? null,
          createdAt: a.createdAt,
        };
      });

      res.json({
        success: true,
        assignmentsGenerated: event.assignmentsGenerated,
        assignmentsGeneratedAt: event.assignmentsGeneratedAt,
        assignments: rows,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/assignments/generate', async (_req, res, next) => {
    try {
      const [participants, event] = await Promise.all([
        db.getParticipants(),
        db.getEvent(),
      ]);

      if (event.assignmentsGenerated) {
        res.status(409).json({
          success: false,
          error:
            'Assignments have already been generated. Use Regenerate if you want to create new assignments.',
        });
        return;
      }

      const active = participants.filter((p) => p.isActive);
      if (active.length < 3) {
        res.status(400).json({
          success: false,
          error: 'At least 3 active participants are required to generate assignments',
        });
        return;
      }

      const pairs = generateDerangement(active.map((p) => p.id));
      const now = new Date().toISOString();
      const assignments: Assignment[] = pairs.map((p) => ({
        giverId: p.giverId,
        receiverId: p.receiverId,
        createdAt: now,
      }));

      await db.saveAssignments(assignments);
      event.assignmentsGenerated = true;
      event.assignmentsGeneratedAt = now;
      event.updatedAt = now;
      await db.saveEvent(event);

      await db.addAuditLog('ASSIGNMENTS_GENERATED', 'admin', {
        count: assignments.length,
      });

      res.status(201).json({
        success: true,
        message: 'Secret Santa assignments generated successfully',
        count: assignments.length,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/assignments/regenerate', async (_req, res, next) => {
    try {
      await db.createBackup('before_regenerate_assignments');
      const [participants, event] = await Promise.all([
        db.getParticipants(),
        db.getEvent(),
      ]);

      const active = participants.filter((p) => p.isActive);
      if (active.length < 3) {
        res.status(400).json({
          success: false,
          error: 'At least 3 active participants are required to regenerate assignments',
        });
        return;
      }

      const pairs = generateDerangement(active.map((p) => p.id));
      const now = new Date().toISOString();
      const assignments: Assignment[] = pairs.map((p) => ({
        giverId: p.giverId,
        receiverId: p.receiverId,
        createdAt: now,
      }));

      // Reset scratch statuses and gift statuses since recipients changed
      const updatedParticipants = participants.map((p) => ({
        ...p,
        scratchStatus: 'pending' as const,
        revealedAt: null,
        giftStatus: 'pending' as const,
        giftSubmittedAt: null,
        giftReceivedAt: null,
        updatedAt: now,
      }));

      await db.saveAssignments(assignments);
      await db.saveParticipants(updatedParticipants);

      event.assignmentsGenerated = true;
      event.assignmentsGeneratedAt = now;
      event.updatedAt = now;
      await db.saveEvent(event);

      await db.addAuditLog('ASSIGNMENTS_REGENERATED', 'admin', {
        count: assignments.length,
      });

      res.json({
        success: true,
        message: 'All assignments regenerated and scratch/gift statuses reset',
        count: assignments.length,
      });
    } catch (err) {
      next(err);
    }
  });

  // Scratch Reset Options
  router.post('/scratch/reset-all', async (_req, res, next) => {
    try {
      await db.createBackup('before_reset_all_scratch');
      const participants = await db.getParticipants();
      const now = new Date().toISOString();

      // Preserve assignments, PINs, invitation statuses, and gift statuses
      const updated = participants.map((p) => ({
        ...p,
        scratchStatus: 'pending' as const,
        revealedAt: null,
        updatedAt: now,
      }));

      await db.saveParticipants(updated);
      await db.addAuditLog('SCRATCH_RESET_ALL', 'admin', {
        count: updated.length,
      });

      res.json({
        success: true,
        message: 'Scratch status reset for all participants',
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/scratch/reset-participant/:id', async (req, res, next) => {
    try {
      const participants = await db.getParticipants();
      const idx = participants.findIndex((p) => p.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ success: false, error: 'Participant not found' });
        return;
      }

      participants[idx].scratchStatus = 'pending';
      participants[idx].revealedAt = null;
      participants[idx].updatedAt = new Date().toISOString();

      await db.saveParticipants(participants);
      await db.addAuditLog('SCRATCH_RESET_PARTICIPANT', 'admin', {
        participantId: participants[idx].id,
      });

      res.json({
        success: true,
        message: `Scratch status reset for ${participants[idx].name}`,
      });
    } catch (err) {
      next(err);
    }
  });

  // Gift Management
  router.get('/gifts', async (_req, res, next) => {
    try {
      const [participants, assignments] = await Promise.all([
        db.getParticipants(),
        db.getAssignments(),
      ]);
      const byId = new Map(participants.map((p) => [p.id, p]));
      const assignmentMap = new Map(assignments.map((a) => [a.giverId, a.receiverId]));

      const gifts = participants.map((p) => {
        const receiverId = assignmentMap.get(p.id);
        return {
          participantId: p.id,
          participantName: p.name,
          assignedToName: receiverId ? byId.get(receiverId)?.name ?? null : null,
          scratchStatus: p.scratchStatus,
          giftStatus: p.giftStatus,
          giftSubmittedAt: p.giftSubmittedAt,
          giftReceivedAt: p.giftReceivedAt,
        };
      });

      res.json({ success: true, gifts });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/gifts/:participantId/status', async (req, res, next) => {
    try {
      const { status } = giftStatusSchema.parse(req.body);
      const participants = await db.getParticipants();
      const idx = participants.findIndex((p) => p.id === req.params.participantId);
      if (idx === -1) {
        res.status(404).json({ success: false, error: 'Participant not found' });
        return;
      }

      const now = new Date().toISOString();
      participants[idx].giftStatus = status as GiftStatus;
      if (status === 'submitted' && !participants[idx].giftSubmittedAt) {
        participants[idx].giftSubmittedAt = now;
      }
      if (status === 'received') {
        if (!participants[idx].giftSubmittedAt) {
          participants[idx].giftSubmittedAt = now;
        }
        participants[idx].giftReceivedAt = now;
      }
      if (status === 'pending') {
        participants[idx].giftSubmittedAt = null;
        participants[idx].giftReceivedAt = null;
      }
      participants[idx].updatedAt = now;

      await db.saveParticipants(participants);
      await db.addAuditLog('GIFT_STATUS_UPDATED', 'admin', {
        participantId: participants[idx].id,
        status,
      });

      res.json({
        success: true,
        message: 'Gift status updated',
        giftStatus: participants[idx].giftStatus,
      });
    } catch (err) {
      next(err);
    }
  });

  // Clear All Event Data (preserves admin account)
  router.post('/data/clear', async (req, res, next) => {
    try {
      const { password } = clearDataSchema.parse(req.body);
      const admin = await db.getAdmin();
      if (!admin) {
        res.status(500).json({ success: false, error: 'Admin account not found' });
        return;
      }

      const valid = await verifyPassword(password, admin.passwordHash);
      if (!valid) {
        res.status(401).json({ success: false, error: 'Incorrect admin password' });
        return;
      }

      const backupPath = await db.createBackup('before_clear_all_data');
      const event = await db.getEvent();
      const now = new Date().toISOString();

      await db.saveParticipants([]);
      await db.saveAssignments([]);
      event.assignmentsGenerated = false;
      event.assignmentsGeneratedAt = null;
      event.updatedAt = now;
      await db.saveEvent(event);

      await db.addAuditLog('EVENT_DATA_CLEARED', admin.username, { backupPath });

      res.json({
        success: true,
        message: 'All event data cleared. Admin account preserved.',
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
