import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import { ipKeyGenerator } from 'express-rate-limit';
import helmet from 'helmet';
import { env } from './config/env.js';
import { logger } from './lib/logger.js';
import { readSession } from './lib/session.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { originCheck } from './middleware/originCheck.js';
import { createLimiter } from './middleware/rateLimit.js';
import { aiRouter } from './routes/ai.js';
import { analyticsRouter } from './routes/analytics.js';
import { authRouter } from './routes/auth.js';
import { calendarRouter, searchRouter } from './routes/discovery.js';
import { healthRouter } from './routes/health.js';
import { invitationsRouter } from './routes/invitations.js';
import { notificationsRouter } from './routes/notifications.js';
import { projectsRouter } from './routes/projects.js';
import { tasksRouter } from './routes/tasks.js';
import { teamsRouter } from './routes/teams.js';

// Shows which TRUST_PROXY_HOPS value fits the host. Logs counts only, never addresses.
function logProxyCounts() {
  const seen = new Set();
  return (req, _res, next) => {
    const count = req.get('x-forwarded-for')?.split(',').length ?? 0;
    if (count <= 10 && !seen.has(count)) {
      seen.add(count);
      logger.info(
        `Request with ${count} forwarded addresses (TRUST_PROXY_HOPS=${env.TRUST_PROXY_HOPS})`,
      );
    }
    next();
  };
}

export function createApp() {
  const app = express();

  // Without the right number of hops, visitors would share limits or could choose their address.
  app.set('trust proxy', env.NODE_ENV === 'production' ? env.TRUST_PROXY_HOPS : false);

  app.use(helmet());
  app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  app.use('/api', (_req, res, next) => {
    // Personal data: neither browsers nor the frontend host may keep copies.
    res.set('Cache-Control', 'no-store');
    next();
  });
  if (env.NODE_ENV === 'production') app.use('/api', logProxyCounts());
  // Before the limiter, so uptime checks are never throttled.
  app.use('/api/health', healthRouter);
  // Test suites send far more requests per minute than a person does.
  const limit = env.NODE_ENV === 'test' ? 10_000 : 300;
  // Per person once signed in, so people sharing an office address do not share a limit.
  const keyGenerator = (req) => readSession(req)?.userId ?? ipKeyGenerator(req.ip);
  app.use(
    '/api',
    createLimiter({ name: 'api', windowMs: 60_000, limit, keyGenerator }),
    originCheck,
  );
  app.use('/api/auth', authRouter);
  app.use('/api/teams', teamsRouter);
  app.use('/api/invitations', invitationsRouter);
  app.use('/api/projects', projectsRouter);
  app.use('/api/tasks', tasksRouter);
  app.use('/api/ai', aiRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/analytics', analyticsRouter);
  app.use('/api/calendar', calendarRouter);
  app.use('/api/search', searchRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
