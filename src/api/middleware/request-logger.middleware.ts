/**
 * Request Logger Middleware
 * Logs all HTTP requests to file
 */

import { Request, Response, NextFunction } from 'express';
import { logger } from '../../utils/logger.js';

export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const startTime = Date.now();

  // Log request
  logger.http('Incoming request', {
    method: req.method,
    path: req.path,
    originalUrl: req.originalUrl,
    query: req.query,
    params: req.params,
    ip: req.ip || req.socket.remoteAddress,
    userAgent: req.get('user-agent'),
    contentType: req.get('content-type'),
  });

  // Log response when finished
  res.on('finish', () => {
    const duration = Date.now() - startTime;
    logger.http('Request completed', {
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      duration: `${duration}ms`,
      contentLength: res.get('content-length'),
    });
  });

  next();
}
