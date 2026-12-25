import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createLimiter } from './middleware/rateLimit.js';
import { healthRouter } from './routes/health.js';

export function createApp() {
  const app = express();

  // One proxy hop in production (the host's load balancer), so req.ip is the real client.
  app.set('trust proxy', env.NODE_ENV === 'production' ? 1 : false);

  app.use(helmet());
  app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  // Before the limiter, so uptime checks are never throttled.
  app.use('/api/health', healthRouter);
  app.use('/api', createLimiter({ name: 'api', windowMs: 60_000, limit: 300 }));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
