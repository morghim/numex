/**
 * Authentication API Routes
 */

import { Router, Request, Response } from 'express';
import { body, validationResult } from 'express-validator';
import cookieParser from 'cookie-parser';
import { authService } from '../../services/auth.service.js';
import { authenticate, AuthenticatedRequest } from '../../middleware/auth.middleware.js';
import { loginRateLimit } from '../../middleware/security.middleware.js';

const router = Router();

// Cookie parser middleware
router.use(cookieParser());

/**
 * Get client IP and user agent
 */
function getSessionInfo(req: Request): { ipAddress?: string; userAgent?: string } {
  return {
    ipAddress:
      (req.headers['x-forwarded-for'] as string)?.split(',')[0] ||
      (req.headers['x-real-ip'] as string) ||
      req.socket.remoteAddress ||
      undefined,
    userAgent: req.headers['user-agent'] || undefined,
  };
}

/**
 * POST /api/auth/login
 * User login
 */
router.post(
  '/login',
  loginRateLimit,
  [
    body('username').trim().notEmpty().withMessage('Username is required'),
    body('password').notEmpty().withMessage('Password is required'),
  ],
  async (req: Request, res: Response) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const { username, password } = req.body;
      const sessionInfo = getSessionInfo(req);

      const { user, tokens } = await authService.login(
        { username, password },
        sessionInfo
      );

      // Set cookies
      res.cookie('accessToken', tokens.accessToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: 15 * 60 * 1000, // 15 minutes
      });

      res.cookie('refreshToken', tokens.refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
      });

      res.json({
        user,
        tokens: {
          accessToken: tokens.accessToken,
          expiresAt: tokens.expiresAt,
        },
      });
    } catch (error: any) {
      res.status(401).json({ error: error.message || 'Login failed' });
    }
  }
);

/**
 * POST /api/auth/logout
 * User logout
 */
router.post('/logout', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const token = req.cookies?.accessToken || req.headers.authorization?.substring(7);

    if (token) {
      authService.logout(token);
    }

    // Clear cookies
    res.clearCookie('accessToken');
    res.clearCookie('refreshToken');

    res.json({ message: 'Logged out successfully' });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Logout failed' });
  }
});

/**
 * POST /api/auth/refresh
 * Refresh access token
 */
router.post('/refresh', async (req: Request, res: Response) => {
  try {
    const refreshToken = req.cookies?.refreshToken || req.body.refreshToken;

    if (!refreshToken) {
      return res.status(401).json({ error: 'Refresh token required' });
    }

    const sessionInfo = getSessionInfo(req);
    const tokens = await authService.refreshAccessToken(refreshToken, sessionInfo);

    // Update cookies
    res.cookie('accessToken', tokens.accessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 15 * 60 * 1000,
    });

    res.cookie('refreshToken', tokens.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.json({
      accessToken: tokens.accessToken,
      expiresAt: tokens.expiresAt,
    });
  } catch (error: any) {
    res.status(401).json({ error: error.message || 'Token refresh failed' });
  }
});

/**
 * GET /api/auth/me
 * Get current user
 */
router.get('/me', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = await authService.getUserById(req.userId!);

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ user });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to get user' });
  }
});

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
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      // TODO: Implement profile update
      res.json({ message: 'Profile update not yet implemented' });
    } catch (error: any) {
      res.status(500).json({ error: error.message || 'Failed to update profile' });
    }
  }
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
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      // TODO: Implement password change
      res.json({ message: 'Password change not yet implemented' });
    } catch (error: any) {
      res.status(500).json({ error: error.message || 'Failed to change password' });
    }
  }
);

export default router;
