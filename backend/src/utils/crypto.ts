import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { config } from '../config.js';

const BCRYPT_ROUNDS = 10;

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function hashPin(pin: string): Promise<string> {
  return bcrypt.hash(pin, BCRYPT_ROUNDS);
}

export async function verifyPin(pin: string, hash: string): Promise<boolean> {
  return bcrypt.compare(pin, hash);
}

export function generateRandomPin(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function encryptPin(pin: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', config.pinEncryptionKey, iv);
  const encrypted = Buffer.concat([cipher.update(pin, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptPin(payload: string): string {
  const parts = payload.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted PIN format');
  }
  const [ivHex, tagHex, dataHex] = parts;
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(tagHex, 'hex');
  const encrypted = Buffer.from(dataHex, 'hex');
  const decipher = crypto.createDecipheriv('aes-256-gcm', config.pinEncryptionKey, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString('utf8');
}

/**
 * Generates a cryptographically secure random derangement of participant IDs.
 * Every giver receives exactly one receiver, nobody receives themselves,
 * and every recipient is assigned exactly once.
 */
export function generateDerangement(ids: string[]): Array<{ giverId: string; receiverId: string }> {
  if (ids.length < 3) {
    throw new Error('At least 3 active participants are required for Secret Santa');
  }

  // Sattolo's algorithm produces a uniformly random cyclic permutation (single cycle),
  // which is guaranteed to be a derangement (no fixed points).
  const receivers = [...ids];
  for (let i = receivers.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i); // 0 <= j < i
    const tmp = receivers[i];
    receivers[i] = receivers[j];
    receivers[j] = tmp;
  }

  const pairs = ids.map((giverId, idx) => ({
    giverId,
    receiverId: receivers[idx],
  }));

  // Strict validation
  const seenReceivers = new Set<string>();
  for (const pair of pairs) {
    if (pair.giverId === pair.receiverId) {
      throw new Error('Derangement validation failed: self-assignment detected');
    }
    if (seenReceivers.has(pair.receiverId)) {
      throw new Error('Derangement validation failed: duplicate receiver detected');
    }
    seenReceivers.add(pair.receiverId);
  }
  if (seenReceivers.size !== ids.length) {
    throw new Error('Derangement validation failed: incomplete assignment');
  }

  return pairs;
}

export function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function normalizePhone(phone: string): string {
  return phone.replace(/[\s\-()+]/g, '');
}
