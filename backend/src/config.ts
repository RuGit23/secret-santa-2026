import dotenv from 'dotenv';
import path from 'node:path';
import crypto from 'node:crypto';

dotenv.config({ path: path.resolve(process.cwd(), '../.env') });
dotenv.config();

const isProd = process.env.NODE_ENV === 'production';

// Derive a deterministic dev-only fallback key if not provided in dev/test;
// in production, require explicit env vars.
function getRequiredSecret(envName: string, devFallback: string): string {
  const val = process.env[envName];
  if (val && val.trim().length >= 16) return val.trim();
  if (isProd) {
    throw new Error(`Missing or weak required environment variable: ${envName}`);
  }
  return devFallback;
}

export const config = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd,
  jwtSecret: getRequiredSecret(
    'JWT_SECRET',
    'dev-only-jwt-secret-key-do-not-use-in-production-2026'
  ),
  pinEncryptionKey: crypto
    .createHash('sha256')
    .update(
      getRequiredSecret(
        'PIN_ENCRYPTION_KEY',
        'dev-only-pin-encryption-key-do-not-use-in-production'
      )
    )
    .digest(),
  dataDir: path.resolve(process.cwd(), process.env.DATA_DIR || '../data'),
  storageDriver: process.env.STORAGE_DRIVER || 'local',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  publicBaseUrl: process.env.PUBLIC_BASE_URL || 'http://localhost:5173',
  adminBootstrap: {
    username: process.env.ADMIN_USERNAME || 'admin',
    email: process.env.ADMIN_EMAIL || 'admin@secretsanta.local',
    password: process.env.ADMIN_PASSWORD || 'ChangeMe@2026!',
  },
  eventDefaults: {
    slug: process.env.EVENT_SLUG || 'christmas2026',
    name: process.env.EVENT_NAME || 'Secret Santa 2026',
  },
};
