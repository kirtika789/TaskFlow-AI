import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { originCheck } from './middleware/originCheck.js';
import { createLimiter } from './middleware/rateLimit.js';
import { aiRouter } from './routes/ai.js';
import { authRouter } from './routes/auth.js';
import { healthRouter } from './routes/health.js';
import { invitationsRouter } from './routes/invitations.js';
import { projectsRouter } from './routes/projects.js';
import { tasksRouter } from './routes/tasks.js';
import { teamsRouter } from './routes/teams.js';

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
  // Test suites send far more requests per minute than a person does.
  const limit = env.NODE_ENV === 'test' ? 10_000 : 300;
  app.use('/api', createLimiter({ name: 'api', windowMs: 60_000, limit }), originCheck);
  app.use('/api/auth', authRouter);
  app.use('/api/teams', teamsRouter);
  app.use('/api/invitations', invitationsRouter);
  app.use('/api/projects', projectsRouter);
  app.use('/api/tasks', tasksRouter);
  app.use('/api/ai', aiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
