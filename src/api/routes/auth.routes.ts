/**
 * Authentication API Routes
 */

import { logger } from '../../utils/logger.js';
import { Router, Request, Response } from 'express';
import { body, validationResult } from 'express-validator';
import cookieParser from 'cookie-parser';
import { authService } from '../../services/auth.service.js';
import { authenticate, AuthenticatedRequest } from '../../middleware/auth.middleware.js';
import { loginRateLimit } from '../../middleware/security.middleware.js';
import { asyncHandler, ApiError } from '../middleware/error-handler.middleware.js';
import { validateBody } from '../middleware/validation.middleware.js';
import { loginSchema } from '../schemas/auth.schemas.js';

const router = Router();

// Cookie parser middleware
router.use(cookieParser());

/**
 * Get client IP and user agent (exported for tests)
 */
export function getSessionInfo(req: Request): { ipAddress?: string; userAgent?: string } {
  const forwarded = req.headers['x-forwarded-for'];
  const realIp = req.headers['x-real-ip'];
  const ua = req.headers['user-agent'];
  return {
    ipAddress:
      (typeof forwarded === 'string' ? forwarded.split(',')[0] : forwarded?.[0]) ||
      (typeof realIp === 'string' ? realIp : realIp?.[0]) ||
      req.socket?.remoteAddress ||
      undefined,
    userAgent: typeof ua === 'string' ? ua : ua?.[0],
  };
}

/**
 * POST /api/auth/login
 * User login
 */
router.post(
  '/login',
  loginRateLimit,
  validateBody(loginSchema),
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const { username, password } = req.body;
      const sessionInfo = getSessionInfo(req);

      const { user, tokens } = await authService.login(
        { username, password },
        sessionInfo
      );

      // Set cookies
      // Use 'lax' for sameSite to work better with cross-origin requests
      // In production with HTTPS, use 'none' if frontend and backend are on different domains
      const isProduction = process.env.NODE_ENV === 'production';
      const cookieSameSite = isProduction && process.env.COOKIE_SAME_SITE 
        ? process.env.COOKIE_SAME_SITE as 'strict' | 'lax' | 'none'
        : 'lax';
      
      res.cookie('accessToken', tokens.accessToken, {
        httpOnly: true,
        secure: isProduction,
        sameSite: cookieSameSite,
        maxAge: 15 * 60 * 1000, // 15 minutes
      });

      res.cookie('refreshToken', tokens.refreshToken, {
        httpOnly: true,
        secure: isProduction,
        sameSite: cookieSameSite,
        maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
      });

      res.json({
        user,
        tokens: {
          accessToken: tokens.accessToken,
          expiresAt: tokens.expiresAt,
        },
      });
    } catch (error: unknown) {
      const err = error as Error;
      logger.error('Login error:', err.message, err.stack);
      throw new ApiError(
        err.message || 'Login failed',
        401,
        'LOGIN_FAILED'
      );
    }
  })
);

/**
 * POST /api/auth/logout
 * User logout
 */
router.post(
  '/logout',
  authenticate,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const authHeader = req.headers?.authorization;
    const token = req.cookies?.accessToken || (typeof authHeader === 'string' ? authHeader.substring(7) : authHeader?.[0]?.substring(7));

    if (token) {
      authService.logout(token);
    }

    // Clear cookies
    res.clearCookie('accessToken');
    res.clearCookie('refreshToken');

    res.json({ message: 'Logged out successfully' });
  })
);

/**
 * POST /api/auth/refresh
 * Refresh access token
 */
router.post(
  '/refresh',
  asyncHandler(async (req: Request, res: Response) => {
    const refreshToken = req.cookies?.refreshToken || req.body.refreshToken;

    if (!refreshToken) {
      throw new ApiError('Refresh token required', 401, 'REFRESH_TOKEN_REQUIRED');
    }

    const sessionInfo = getSessionInfo(req);
    const tokens = await authService.refreshAccessToken(refreshToken, sessionInfo);

    // Update cookies
    const isProduction = process.env.NODE_ENV === 'production';
    const cookieSameSite = isProduction && process.env.COOKIE_SAME_SITE 
      ? process.env.COOKIE_SAME_SITE as 'strict' | 'lax' | 'none'
      : 'lax';
    
    res.cookie('accessToken', tokens.accessToken, {
      httpOnly: true,
      secure: isProduction,
      sameSite: cookieSameSite,
      maxAge: 15 * 60 * 1000,
    });

    res.cookie('refreshToken', tokens.refreshToken, {
      httpOnly: true,
      secure: isProduction,
      sameSite: cookieSameSite,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.json({
      accessToken: tokens.accessToken,
      expiresAt: tokens.expiresAt,
    });
  })
);

/**
 * GET /api/auth/me
 * Get current user
 */
router.get(
  '/me',
  authenticate,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const user = await authService.getUserById(req.userId!);

    if (!user) {
      throw new ApiError('User not found', 404, 'USER_NOT_FOUND');
    }

    res.json({ user });
  })
);

/**
 * PUT /api/auth/profile
 * Update user profile
 */
router.put(
  '/profile',
  authenticate,
  [
    body('fullName').optional().trim(),
    body('email').optional().isEmail().withMessage('Invalid email'),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      throw new ApiError(
        'Validation failed',
        400,
        'VALIDATION_ERROR',
        { errors: errors.array() }
      );
    }

    // TODO: Implement profile update
    res.json({ message: 'Profile update not yet implemented' });
  })
);

/**
 * PUT /api/auth/password
 * Change password
 */
router.put(
  '/password',
  authenticate,
  [
    body('currentPassword').notEmpty().withMessage('Current password is required'),
    body('newPassword')
      .isLength({ min: 8 })
      .withMessage('Password must be at least 8 characters'),
  ],
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      throw new ApiError(
        'Validation failed',
        400,
        'VALIDATION_ERROR',
        { errors: errors.array() }
      );
    }

    // TODO: Implement password change
    res.json({ message: 'Password change not yet implemented' });
  })
);

export default router;
