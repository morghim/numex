/**
 * Request Logger Middleware
 * Structured logging for all HTTP requests with context propagation
 */

import { Request, Response, NextFunction } from 'express';
import { randomUUID } from 'crypto';
import { logger, setLogContext, clearLogContext, logWithContext } from '../../utils/logger.js';

export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const startTime = Date.now();
  const requestId = randomUUID();
  const contextId = `req-${requestId}`;

  // Set request context
  setLogContext(contextId, {
    requestId,
    method: req.method,
    path: req.path,
    originalUrl: req.originalUrl,
    ip: req.ip || req.socket.remoteAddress,
    userAgent: req.get('user-agent'),
    userId: (req as any).user?.id, // If authenticated
  });

  // Add request ID to response headers
  res.setHeader('X-Request-ID', requestId);

  // Log incoming request with context
  logWithContext('http', contextId, 'Incoming request', {
    method: req.method,
    path: req.path,
    originalUrl: req.originalUrl,
    query: req.query,
    params: req.params,
    ip: req.ip || req.socket.remoteAddress,
    userAgent: req.get('user-agent'),
    contentType: req.get('content-type'),
    contentLength: req.get('content-length'),
  });

  // Log response when finished
  res.on('finish', () => {
    const duration = Date.now() - startTime;
    
    logWithContext('http', contextId, 'Request completed', {
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      duration: `${duration}ms`,
      durationMs: duration,
      contentLength: res.get('content-length'),
      statusCategory: Math.floor(res.statusCode / 100), // 2xx, 3xx, 4xx, 5xx
    });

    // Clear context after request completes
    clearLogContext(contextId);
  });

  // Handle errors
  res.on('error', (error: Error) => {
    logWithContext('error', contextId, 'Request error', {
      method: req.method,
      path: req.path,
      error: error.message,
      stack: error.stack,
    });
    clearLogContext(contextId);
  });

  // Store request ID in request object for use in handlers
  (req as any).requestId = requestId;
  (req as any).contextId = contextId;

  next();
}
