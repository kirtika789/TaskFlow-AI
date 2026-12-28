import { ZodError } from 'zod';
import { AppError } from '../lib/errors.js';
import { logger } from '../lib/logger.js';

export function notFoundHandler(req, _res, next) {
  next(new AppError(404, 'NOT_FOUND', `No route for ${req.method} ${req.path}`));
}

function toAppError(error) {
  if (error instanceof AppError) return error;
  if (error instanceof ZodError) {
    const details = error.issues.map(({ path, message }) => ({ field: path.join('.'), message }));
    return new AppError(400, 'VALIDATION_ERROR', 'Some fields are invalid', details);
  }
  if (error?.type === 'entity.parse.failed') {
    return new AppError(400, 'INVALID_JSON', 'The request body is not valid JSON');
  }
  if (error?.type === 'entity.too.large') {
    return new AppError(413, 'PAYLOAD_TOO_LARGE', 'The request body is too large');
  }
  if (error?.code === 'P2002') {
    return new AppError(409, 'CONFLICT', 'That record already exists');
  }
  if (error?.code === 'P2025') {
    return new AppError(404, 'NOT_FOUND', 'Not found');
  }
  return null;
}

// Express identifies error handlers by their four parameters.
export function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    next(error);
    return;
  }
  const known = toAppError(error);
  // Calendar links contain a secret, which must not reach the log.
  const path = req.path.replace(/(\/feed\/).+/, '$1…');
  if (!known) logger.error(`Unhandled error on ${req.method} ${path}`, error);
  const safe = known ?? new AppError(500, 'INTERNAL_ERROR', 'Something went wrong on our side');
  res.status(safe.status).json({
    error: {
      code: safe.code,
      message: safe.message,
      ...(safe.details && { details: safe.details }),
    },
  });
}
