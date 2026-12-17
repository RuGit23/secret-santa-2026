import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { config } from './config.js';
import { DbService } from './services/dbService.js';
import { createAdminAuthRoutes } from './routes/adminAuthRoutes.js';
import { createAdminParticipantsRoutes } from './routes/adminParticipantsRoutes.js';
import { createAdminOperationsRoutes } from './routes/adminOperationsRoutes.js';
import { createPublicRoutes } from './routes/publicRoutes.js';
import { errorHandler } from './middleware/errorHandler.js';

export function createApp(db: DbService) {
  const app = express();

  app.set('trust proxy', 1);
  app.use(
    helmet({
      contentSecurityPolicy: config.isProd ? undefined : false,
    })
  );
  app.use(
    cors({
      origin: config.corsOrigin.split(',').map((s) => s.trim()),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.json({ success: true, status: 'ok', timestamp: new Date().toISOString() });
  });

  app.use('/api/admin', createAdminAuthRoutes(db));
  app.use('/api/admin/participants', createAdminParticipantsRoutes(db));
  app.use('/api/admin', createAdminOperationsRoutes(db));
  app.use('/api/public', createPublicRoutes(db));

  app.use((_req, res) => {
    res.status(404).json({ success: false, error: 'Endpoint not found' });
  });

  app.use(errorHandler);

  return app;
}
