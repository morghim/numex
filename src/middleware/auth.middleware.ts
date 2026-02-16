/**
 * Authentication Middleware
 * Protects API routes with authentication and authorization
 */

import { logger } from '../utils/logger.js';
import { Request, Response, NextFunction } from 'express';
import { authService } from '../services/auth.service.js';

export interface AuthenticatedRequest extends Request {
  userId?: string;
  user?: any;
  cookies?: Record<string, string | undefined>;
  headers?: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string };
  params?: Record<string, string | string[]>;
  route?: { path?: string };
}

/**
 * Extract token from request
 */
function extractToken(req: Request): string | null {
  // Check Authorization header
  const authHeader = req.headers.authorization;
  const headerStr = typeof authHeader === 'string' ? authHeader : authHeader?.[0];
  if (headerStr && headerStr.startsWith('Bearer ')) {
    return headerStr.substring(7);
  }

  // Check cookie
  if (req.cookies && req.cookies.accessToken) {
    return req.cookies.accessToken;
  }

  return null;
}

/**
 * Authentication middleware
 * Verifies access token and attaches user to request
 * Enhanced with better error handling and token refresh support
 */
export async function authenticate(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractToken(req);

    if (!token) {
      res.status(401).json({ 
        error: 'Authentication required',
        code: 'AUTH_REQUIRED',
        message: 'Please provide a valid access token'
      });
      return;
    }

    // Verify token
    let session = authService.verifyAccessToken(token);
    
    // If token is expired, try to refresh it
    if (!session) {
      const refreshToken = req.cookies?.refreshToken;
      if (refreshToken) {
        try {
          const forwarded = req.headers['x-forwarded-for'];
          const ua = req.headers['user-agent'];
          const newTokens = await authService.refreshAccessToken(refreshToken, {
            ipAddress: (typeof forwarded === 'string' ? forwarded : forwarded?.[0]) || req.socket?.remoteAddress,
            userAgent: typeof ua === 'string' ? ua : ua?.[0]
          });
          if (newTokens) {
            // Set new tokens in response
            res.cookie('accessToken', newTokens.accessToken, {
              httpOnly: true,
              secure: process.env.NODE_ENV === 'production',
              sameSite: 'strict',
              maxAge: 15 * 60 * 1000 // 15 minutes
            });
            res.cookie('refreshToken', newTokens.refreshToken, {
              httpOnly: true,
              secure: process.env.NODE_ENV === 'production',
              sameSite: 'strict',
              maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
            });
            
            // Verify new token
            session = authService.verifyAccessToken(newTokens.accessToken);
          }
        } catch (refreshError) {
          // Refresh failed, continue with original error
        }
      }
    }

    if (!session) {
      res.status(401).json({ 
        error: 'Invalid or expired token',
        code: 'TOKEN_INVALID',
        message: 'Your session has expired. Please log in again.'
      });
      return;
    }

    // Session validation is handled by verifyAccessToken
    // No need to check expiresAt separately

    const user = await authService.getUserById(session.userId);

    if (!user) {
      res.status(401).json({ 
        error: 'User not found',
        code: 'USER_NOT_FOUND',
        message: 'User account not found'
      });
      return;
    }

    if (user.status !== 'active') {
      res.status(403).json({ 
        error: 'User account inactive',
        code: 'USER_INACTIVE',
        message: 'Your account has been deactivated. Please contact support.'
      });
      return;
    }

    req.userId = session.userId;
    req.user = user;

    next();
  } catch (error: any) {
    logger.error('Authentication error:', error);
    res.status(401).json({ 
      error: 'Authentication failed',
      code: 'AUTH_ERROR',
      message: error.message || 'An error occurred during authentication'
    });
  }
}

/**
 * Authorization middleware factory
 * Creates middleware to check user permissions
 */
export function requirePermission(permission: string) {
  return async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.userId) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }

      const hasPermission = await authService.hasPermission(req.userId, permission);

      if (!hasPermission) {
        res.status(403).json({ error: 'Insufficient permissions' });
        return;
      }

      next();
    } catch (error) {
      res.status(403).json({ error: 'Authorization failed' });
    }
  };
}

/**
 * Require specific role
 */
export function requireRole(...roles: string[]) {
  return async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.user || !req.user.role) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }

      if (!roles.includes(req.user.role)) {
        res.status(403).json({ error: 'Insufficient role' });
        return;
      }

      next();
    } catch (error) {
      res.status(403).json({ error: 'Authorization failed' });
    }
  };
}
