/**
 * Security Middleware
 * Implements security best practices
 */

import { Request, Response, NextFunction } from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { authService } from '../services/auth.service.js';
import { AuthenticatedRequest } from './auth.middleware.js';

/**
 * Get client IP address
 */
function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  const realIp = req.headers['x-real-ip'];
  const first = typeof forwarded === 'string' ? forwarded.split(',')[0] : forwarded?.[0];
  const ip = first || (typeof realIp === 'string' ? realIp : realIp?.[0]) || req.socket?.remoteAddress;
  return ip || 'unknown';
}

/**
 * Get user agent
 */
function getUserAgent(req: Request): string {
  const ua = req.headers['user-agent'];
  return (typeof ua === 'string' ? ua : ua?.[0]) || 'unknown';
}

/**
 * Security headers middleware
 */
export const securityHeaders = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", 'data:', 'https:'],
      connectSrc: ["'self'"],
      fontSrc: ["'self'"],
      objectSrc: ["'none'"],
      mediaSrc: ["'self'"],
      frameSrc: ["'none'"],
    },
  },
  crossOriginEmbedderPolicy: false, // Allow iframe embedding if needed
});

/**
 * Rate limiting for login endpoint
 */
export const loginRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // 5 attempts per window
  message: 'Too many login attempts, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => {
    // Skip rate limiting for successful logins
    return false;
  },
});

/**
 * Rate limiting for API endpoints
 */
export const apiRateLimit = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 100, // 100 requests per minute
  message: 'Too many requests, please slow down.',
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req: AuthenticatedRequest) => {
    // Rate limit by user ID if authenticated, otherwise by IP
    return req.userId || getClientIp(req);
  },
});

/**
 * Rate limiting for webhooks
 */
export const webhookRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 1000, // 1000 requests per hour
  message: 'Too many webhook requests',
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * Audit logging middleware
 */
export function auditLog(action: string) {
  return async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    // Log after response is sent
    const originalSend = res.send;
    res.send = function (body: any) {
      // Log the action
      const resourceId = req.params.id || req.params.resourceId;
      const resourceIdStr = Array.isArray(resourceId) ? resourceId[0] : resourceId;
      authService.logAudit(
        req.userId || null,
        action,
        req.params.resourceType || req.route?.path,
        resourceIdStr,
        {
          method: req.method,
          path: req.path,
          statusCode: res.statusCode,
        },
        getClientIp(req),
        getUserAgent(req)
      );

      return originalSend.call(this, body);
    };

    next();
  };
}

/**
 * CORS configuration
 */
export function configureCORS(allowedOrigins: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const origin = req.headers.origin;
    const originStr = Array.isArray(origin) ? origin[0] : origin;

    if (originStr && allowedOrigins.includes(originStr)) {
      res.setHeader('Access-Control-Allow-Origin', originStr);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader(
        'Access-Control-Allow-Methods',
        'GET, POST, PUT, DELETE, PATCH, OPTIONS'
      );
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Requested-With'
      );
    }

    if (req.method === 'OPTIONS') {
      res.sendStatus(200);
      return;
    }

    next();
  };
}

/**
 * Input sanitization middleware
 * Basic XSS prevention
 */
export function sanitizeInput(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  // Recursively sanitize object
  const sanitize = (obj: any): any => {
    if (typeof obj === 'string') {
      // Remove potentially dangerous characters
      return obj
        .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
        .replace(/javascript:/gi, '')
        .replace(/on\w+\s*=/gi, '');
    }

    if (Array.isArray(obj)) {
      return obj.map(sanitize);
    }

    if (obj && typeof obj === 'object') {
      const sanitized: any = {};
      for (const key in obj) {
        sanitized[key] = sanitize(obj[key]);
      }
      return sanitized;
    }

    return obj;
  };

  if (req.body) {
    req.body = sanitize(req.body);
  }

  if (req.query) {
    req.query = sanitize(req.query);
  }

  next();
}
