import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

export const api = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

export interface AdminInfo {
  id: string;
  username: string;
  email: string;
}

export interface EventConfig {
  id: string;
  slug: string;
  name: string;
  welcomeMessage: string;
  isActive: boolean;
  assignmentsGenerated: boolean;
  assignmentsGeneratedAt: string | null;
}

export interface DashboardStats {
  totalParticipants: number;
  activeParticipants: number;
  totalAssignments: number;
  scratchedCards: number;
  pendingScratches: number;
  giftsSubmitted: number;
  giftsPending: number;
  giftsReceived: number;
  invitationsSent: number;
}

export interface ParticipantItem {
  id: string;
  name: string;
  normalizedName: string;
  mobile: string;
  isActive: boolean;
  scratchStatus: 'pending' | 'completed';
  revealedAt: string | null;
  giftStatus: 'pending' | 'submitted' | 'received';
  giftSubmittedAt: string | null;
  giftReceivedAt: string | null;
  invitationStatus: 'not_sent' | 'whatsapp_opened' | 'marked_as_sent';
  assignedToName: string | null;
  createdAt: string;
}

export interface AssignmentRow {
  giverId: string;
  giverName: string;
  giverMobile: string;
  receiverId: string;
  receiverName: string;
  scratchStatus: 'pending' | 'completed';
  revealedAt: string | null;
  giftStatus: 'pending' | 'submitted' | 'received';
  giftSubmittedAt: string | null;
  giftReceivedAt: string | null;
  createdAt: string;
}
