export type ScratchStatus = 'pending' | 'completed';
export type GiftStatus = 'pending' | 'submitted' | 'received';
export type InvitationStatus = 'not_sent' | 'whatsapp_opened' | 'marked_as_sent';

export interface AdminRecord {
  id: string;
  username: string;
  email: string;
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
}

export interface EventConfig {
  id: string;
  slug: string;
  name: string;
  welcomeMessage: string;
  adminWhatsappNumber?: string;
  isActive: boolean;
  assignmentsGenerated: boolean;
  assignmentsGeneratedAt: string | null;
  updatedAt: string;
}

export interface Participant {
  id: string;
  name: string;
  normalizedName: string;
  mobile: string;
  pinHash: string;
  pinEncrypted: string;
  isActive: boolean;
  scratchStatus: ScratchStatus;
  revealedAt: string | null;
  giftStatus: GiftStatus;
  giftSubmittedAt: string | null;
  giftReceivedAt: string | null;
  invitationStatus: InvitationStatus;
  failedPinAttempts: number;
  pinLockedUntil: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Assignment {
  giverId: string;
  receiverId: string;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  action: string;
  actor: string;
  details: Record<string, unknown>;
  timestamp: string;
}

export interface AdminsFile {
  admin: AdminRecord | null;
}

export interface EventFile {
  event: EventConfig;
}

export interface ParticipantsFile {
  participants: Participant[];
}

export interface AssignmentsFile {
  assignments: Assignment[];
}

export interface AuditLogsFile {
  logs: AuditLog[];
}
