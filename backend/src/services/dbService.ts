import crypto from 'node:crypto';
import { config } from '../config.js';
import {
  LocalJsonStorageAdapter,
  type StorageAdapter,
} from '../storage/storageAdapter.js';
import type {
  AdminRecord,
  AdminsFile,
  Assignment,
  AssignmentsFile,
  AuditLog,
  AuditLogsFile,
  EventConfig,
  EventFile,
  Participant,
  ParticipantsFile,
} from '../types/index.js';
import { hashPassword } from '../utils/crypto.js';

export class DbService {
  private readonly storage: StorageAdapter;

  constructor(storage?: StorageAdapter) {
    this.storage = storage ?? new LocalJsonStorageAdapter(config.dataDir);
  }

  async init(): Promise<void> {
    await this.bootstrapAdmin();
    await this.bootstrapEvent();
  }

  private async bootstrapAdmin(): Promise<void> {
    const data = await this.storage.read<AdminsFile>('admin', { admin: null });
    if (!data.admin) {
      const now = new Date().toISOString();
      const passwordHash = await hashPassword(config.adminBootstrap.password);
      const admin: AdminRecord = {
        id: 'admin-001',
        username: config.adminBootstrap.username,
        email: config.adminBootstrap.email,
        passwordHash,
        createdAt: now,
        updatedAt: now,
      };
      await this.storage.write<AdminsFile>('admin', { admin });
    }
  }

  private async bootstrapEvent(): Promise<void> {
    const defaultEvent: EventFile = {
      event: {
        id: 'event-2026',
        slug: config.eventDefaults.slug,
        name: config.eventDefaults.name,
        welcomeMessage:
          'Welcome to Secret Santa 2026! Enter your name and private 6-digit PIN to reveal your Secret Santa match.',
        isActive: true,
        assignmentsGenerated: false,
        assignmentsGeneratedAt: null,
        updatedAt: new Date().toISOString(),
      },
    };
    await this.storage.read<EventFile>('event', defaultEvent);
  }

  async getAdmin(): Promise<AdminRecord | null> {
    const data = await this.storage.read<AdminsFile>('admin', { admin: null });
    return data.admin;
  }

  async saveAdmin(admin: AdminRecord): Promise<void> {
    await this.storage.write<AdminsFile>('admin', { admin });
  }

  async getEvent(): Promise<EventConfig> {
    const data = await this.storage.read<EventFile>('event', {
      event: {
        id: 'event-2026',
        slug: config.eventDefaults.slug,
        name: config.eventDefaults.name,
        welcomeMessage:
          'Welcome to Secret Santa 2026! Enter your name and private 6-digit PIN to reveal your Secret Santa match.',
        isActive: true,
        assignmentsGenerated: false,
        assignmentsGeneratedAt: null,
        updatedAt: new Date().toISOString(),
      },
    });
    return data.event;
  }

  async saveEvent(event: EventConfig): Promise<void> {
    await this.storage.write<EventFile>('event', { event });
  }

  async getParticipants(): Promise<Participant[]> {
    const data = await this.storage.read<ParticipantsFile>('participants', {
      participants: [],
    });
    return data.participants;
  }

  async saveParticipants(participants: Participant[]): Promise<void> {
    await this.storage.write<ParticipantsFile>('participants', { participants });
  }

  async getAssignments(): Promise<Assignment[]> {
    const data = await this.storage.read<AssignmentsFile>('assignments', {
      assignments: [],
    });
    return data.assignments;
  }

  async saveAssignments(assignments: Assignment[]): Promise<void> {
    await this.storage.write<AssignmentsFile>('assignments', { assignments });
  }

  async addAuditLog(
    action: string,
    actor: string,
    details: Record<string, unknown> = {}
  ): Promise<void> {
    const data = await this.storage.read<AuditLogsFile>('audit-logs', {
      logs: [],
    });
    const entry: AuditLog = {
      id: crypto.randomUUID(),
      action,
      actor,
      details,
      timestamp: new Date().toISOString(),
    };
    data.logs.unshift(entry);
    // Keep last 1000 logs
    if (data.logs.length > 1000) {
      data.logs = data.logs.slice(0, 1000);
    }
    await this.storage.write<AuditLogsFile>('audit-logs', data);
  }

  async getAuditLogs(): Promise<AuditLog[]> {
    const data = await this.storage.read<AuditLogsFile>('audit-logs', {
      logs: [],
    });
    return data.logs;
  }

  async createBackup(label: string): Promise<string> {
    return this.storage.createBackup(label);
  }
}
