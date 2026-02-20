/**
 * Server Factory
 * Creates and configures Express applications with a shared middleware pipeline.
 * Eliminates duplication between src/server.ts and src/api/server.ts.
 */

import express, { Express, Request, Response, NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import { securityHeaders, apiRateLimit, configureCORS, sanitizeInput } from '../middleware/security.middleware.js';
import { logger } from '../utils/logger.js';

export interface ServerOptions {
  /** Enable CORS with these origins */
  allowedOrigins?: string[];
  /** Enable cookie parser (needed for auth) */
  enableCookieParser?: boolean;
  /** Trust proxy (for reverse proxy setups) */
  trustProxy?: boolean;
  /** Request body size limit */
  bodyLimit?: string;
  /** Paths that should receive raw body (for webhook signature verification) */
  rawBodyPaths?: ((path: string) => boolean)[];
}

const DEFAULT_OPTIONS: Required<ServerOptions> = {
  allowedOrigins: ['http://localhost:5173', 'http://localhost:3000', 'http://localhost:8081'],
  enableCookieParser: true,
  trustProxy: true,
  bodyLimit: '10mb',
  rawBodyPaths: [],
};

/**
 * Check if a given request path should receive a raw body (for signature verification).
 */
function shouldUseRawBody(path: string, matchers: ((path: string) => boolean)[]): boolean {
  return matchers.some((fn) => fn(path));
}

/**
 * Create a configured Express application with core middleware.
 */
export function createServer(opts: ServerOptions = {}): Express {
  const options = { ...DEFAULT_OPTIONS, ...opts };
  const app = express();

  // Trust proxy: use number (1 = trust one nginx hop) not boolean true,
  // to satisfy express-rate-limit's ERR_ERL_PERMISSIVE_TRUST_PROXY check.
  if (options.trustProxy) {
    app.set('trust proxy', 1);
  }

  // Request logger (first middleware)
  app.use((req: Request, _res: Response, next: NextFunction) => {
    const ua = req.headers['user-agent'];
    const uaStr = typeof ua === 'string' ? ua : ua?.[0];
    logger.http(`${req.method} ${req.originalUrl}`, {
      ip: req.ip,
      userAgent: uaStr?.substring(0, 80),
      githubEvent: req.headers['x-github-event'] || undefined,
    });
    next();
  });

  // CORS (skip for raw body / webhook paths)
  const corsMiddleware = configureCORS(
    process.env.ALLOWED_ORIGINS
      ? process.env.ALLOWED_ORIGINS.split(',')
      : options.allowedOrigins
  );
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (shouldUseRawBody(req.path ?? '', options.rawBodyPaths)) return next();
    corsMiddleware(req, res, next);
  });

  // Cookie parser
  if (options.enableCookieParser) {
    app.use(cookieParser());
  }

  // Body parsing — raw for webhook paths, JSON for everything else
  const rawParser = express.raw({ type: 'application/json' });
  const jsonParser = express.json({ limit: options.bodyLimit });
  const urlencodedParser = express.urlencoded({ extended: true, limit: options.bodyLimit });

  app.use((req: Request, res: Response, next: NextFunction) => {
    if (shouldUseRawBody(req.originalUrl || (req.path ?? ''), options.rawBodyPaths)) {
      rawParser(req, res, next);
    } else {
      jsonParser(req, res, () => {
        // Body parsers expect Node IncomingMessage; Express Request is compatible at runtime
        urlencodedParser(req, res, next);
      });
    }
  });

  // Input sanitization (skip webhook paths)
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (shouldUseRawBody(req.originalUrl || (req.path ?? ''), options.rawBodyPaths)) return next();
    sanitizeInput(req, res, next);
  });

  // Security headers (skip webhook paths)
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (shouldUseRawBody(req.originalUrl || (req.path ?? ''), options.rawBodyPaths)) return next();
    // @ts-expect-error - Express Request compatible with IncomingMessage at runtime
    securityHeaders(req, res, next);
  });

  return app;
}

/**
 * Apply rate limiting to API routes.
 */
export function applyRateLimiting(app: Express, apiPrefix = '/api'): void {
  app.use((req: Request, res: Response, next: NextFunction) => {
    const path = req.path ?? '';
    if (
      path.startsWith('/health') ||
      path.startsWith('/assets') ||
      path === '/' ||
      !path.startsWith(apiPrefix)
    ) {
      return next();
    }
    apiRateLimit(req, res, next);
  });
}

/**
 * Apply standard error handling (404 + 500).
 */
export function applyErrorHandling(app: Express): void {
  // 404 handler
  app.use((req: Request, res: Response) => {
    if (res.headersSent || res.writableEnded) return;
    logger.warn('404 Not Found', { path: req.path, method: req.method });
    res.status(404).json({ error: 'Not found', path: req.path });
  });

  // Error handler
  app.use((err: Error, req: Request, res: Response, _next: NextFunction) => {
    logger.error('Server Error', { error: err.message, stack: err.stack, path: req.path });
    if (!res.headersSent) {
      res.status(500).json({
        error: 'Internal server error',
        message: process.env.NODE_ENV === 'development' ? err.message : undefined,
      });
    }
  });
}

/**
 * Apply a health check endpoint.
 */
export function applyHealthCheck(app: Express, extra: Record<string, any> = {}): void {
  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      ...extra,
    });
  });
}
