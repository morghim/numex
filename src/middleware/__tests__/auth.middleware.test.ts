/**
 * Unit Tests for Authentication Middleware
 * Tests authentication and authorization middleware
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { authenticate, requirePermission, requireRole } from '../auth.middleware.js';
import { authService } from '../../services/auth.service.js';

// Mock auth service
vi.mock('../../services/auth.service.js', () => ({
  authService: {
    verifyAccessToken: vi.fn(),
    getUserById: vi.fn(),
    hasPermission: vi.fn(),
    refreshAccessToken: vi.fn(),
  },
}));

describe('Authentication Middleware', () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: any;

  beforeEach(() => {
    mockReq = {
      headers: {},
      cookies: {},
    };
    mockRes = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
      cookie: vi.fn().mockReturnThis(),
    };
    mockNext = vi.fn();
    vi.clearAllMocks();
  });

  describe('authenticate', () => {
    it('should authenticate with valid Bearer token', async () => {
      const token = 'valid-token';
      const session = { userId: 'user-123' };
      const user = { id: 'user-123', status: 'active', email: 'test@example.com' };

      mockReq.headers.authorization = `Bearer ${token}`;
      vi.mocked(authService.verifyAccessToken).mockReturnValue(session);
      vi.mocked(authService.getUserById).mockResolvedValue(user);

      await authenticate(mockReq, mockRes, mockNext);

      expect(authService.verifyAccessToken).toHaveBeenCalledWith(token);
      expect(authService.getUserById).toHaveBeenCalledWith('user-123');
      expect(mockReq.userId).toBe('user-123');
      expect(mockReq.user).toEqual(user);
      expect(mockNext).toHaveBeenCalled();
      expect(mockRes.status).not.toHaveBeenCalled();
    });

    it('should authenticate with token from cookie', async () => {
      const token = 'cookie-token';
      const session = { userId: 'user-456' };
      const user = { id: 'user-456', status: 'active' };

      mockReq.cookies.accessToken = token;
      vi.mocked(authService.verifyAccessToken).mockReturnValue(session);
      vi.mocked(authService.getUserById).mockResolvedValue(user);

      await authenticate(mockReq, mockRes, mockNext);

      expect(authService.verifyAccessToken).toHaveBeenCalledWith(token);
      expect(mockNext).toHaveBeenCalled();
    });

    it('should authenticate when Authorization header is array (uses first element)', async () => {
      const token = 'array-header-token';
      mockReq.headers.authorization = ['Bearer ' + token];
      vi.mocked(authService.verifyAccessToken).mockReturnValue({ userId: 'user-arr' });
      vi.mocked(authService.getUserById).mockResolvedValue({ id: 'user-arr', status: 'active' });

      await authenticate(mockReq, mockRes, mockNext);

      expect(authService.verifyAccessToken).toHaveBeenCalledWith(token);
      expect(mockNext).toHaveBeenCalled();
    });

    it('should reject request with no token', async () => {
      await authenticate(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'Authentication required',
          code: 'AUTH_REQUIRED',
        })
      );
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should reject invalid token', async () => {
      mockReq.headers.authorization = 'Bearer invalid-token';
      vi.mocked(authService.verifyAccessToken).mockReturnValue(null);

      await authenticate(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'Invalid or expired token',
          code: 'TOKEN_INVALID',
        })
      );
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should reject when user not found', async () => {
      const token = 'valid-token';
      const session = { userId: 'user-999' };

      mockReq.headers.authorization = `Bearer ${token}`;
      vi.mocked(authService.verifyAccessToken).mockReturnValue(session);
      vi.mocked(authService.getUserById).mockResolvedValue(null);

      await authenticate(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'User not found',
          code: 'USER_NOT_FOUND',
        })
      );
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should reject inactive user', async () => {
      const token = 'valid-token';
      const session = { userId: 'user-123' };
      const user = { id: 'user-123', status: 'inactive' };

      mockReq.headers.authorization = `Bearer ${token}`;
      vi.mocked(authService.verifyAccessToken).mockReturnValue(session);
      vi.mocked(authService.getUserById).mockResolvedValue(user);

      await authenticate(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'User account inactive',
          code: 'USER_INACTIVE',
        })
      );
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should handle authentication errors', async () => {
      mockReq.headers.authorization = 'Bearer error-token';
      vi.mocked(authService.verifyAccessToken).mockImplementation(() => {
        throw new Error('Verification error');
      });

      await authenticate(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'Authentication failed',
          code: 'AUTH_ERROR',
        })
      );
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should use fallback message when thrown value has no message', async () => {
      mockReq.headers.authorization = 'Bearer token';
      vi.mocked(authService.verifyAccessToken).mockImplementation(() => {
        throw { code: 'CUSTOM' };
      });

      await authenticate(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'Authentication failed',
          code: 'AUTH_ERROR',
          message: 'An error occurred during authentication',
        })
      );
    });

    it('should extract token when Authorization header is array', async () => {
      const token = 'array-bearer-token';
      const session = { userId: 'user-123' };
      const user = { id: 'user-123', status: 'active' };

      mockReq.headers.authorization = [`Bearer ${token}`];
      vi.mocked(authService.verifyAccessToken).mockReturnValue(session);
      vi.mocked(authService.getUserById).mockResolvedValue(user);

      await authenticate(mockReq, mockRes, mockNext);

      expect(authService.verifyAccessToken).toHaveBeenCalledWith(token);
      expect(mockNext).toHaveBeenCalled();
    });

    it('should prefer Bearer token over cookie', async () => {
      const bearerToken = 'bearer-token';
      const cookieToken = 'cookie-token';
      const session = { userId: 'user-123' };
      const user = { id: 'user-123', status: 'active' };

      mockReq.headers.authorization = `Bearer ${bearerToken}`;
      mockReq.cookies.accessToken = cookieToken;
      vi.mocked(authService.verifyAccessToken).mockReturnValue(session);
      vi.mocked(authService.getUserById).mockResolvedValue(user);

      await authenticate(mockReq, mockRes, mockNext);

      expect(authService.verifyAccessToken).toHaveBeenCalledWith(bearerToken);
      expect(mockNext).toHaveBeenCalled();
    });

    it('should refresh expired token when refreshToken cookie present', async () => {
      mockReq.headers.authorization = 'Bearer expired-token';
      mockReq.cookies = { accessToken: 'expired', refreshToken: 'valid-refresh' };
      mockReq.socket = { remoteAddress: '127.0.0.1' };
      mockReq.headers['x-forwarded-for'] = '10.0.0.1';
      mockReq.headers['user-agent'] = 'TestAgent';

      vi.mocked(authService.verifyAccessToken)
        .mockReturnValueOnce(null)
        .mockReturnValueOnce({ userId: 'user-1' });
      vi.mocked(authService.refreshAccessToken).mockResolvedValue({
        accessToken: 'new-access',
        refreshToken: 'new-refresh',
        expiresAt: new Date(),
      });
      vi.mocked(authService.getUserById).mockResolvedValue({ id: 'user-1', status: 'active' });

      await authenticate(mockReq, mockRes, mockNext);

      expect(authService.refreshAccessToken).toHaveBeenCalledWith(
        'valid-refresh',
        expect.objectContaining({ ipAddress: '10.0.0.1', userAgent: 'TestAgent' })
      );
      expect(mockRes.cookie).toHaveBeenCalledWith('accessToken', 'new-access', expect.any(Object));
      expect(mockRes.cookie).toHaveBeenCalledWith('refreshToken', 'new-refresh', expect.any(Object));
      expect(mockNext).toHaveBeenCalled();
    });

    it('should pass array x-forwarded-for and user-agent to refreshAccessToken', async () => {
      mockReq.headers.authorization = 'Bearer expired';
      mockReq.cookies = { accessToken: 'expired', refreshToken: 'refresh-ok' };
      mockReq.socket = { remoteAddress: '127.0.0.1' };
      mockReq.headers['x-forwarded-for'] = ['192.168.1.1', '10.0.0.1'];
      mockReq.headers['user-agent'] = ['Mozilla/5.0', 'Custom'];

      vi.mocked(authService.verifyAccessToken)
        .mockReturnValueOnce(null)
        .mockReturnValueOnce({ userId: 'u1' });
      vi.mocked(authService.refreshAccessToken).mockResolvedValue({
        accessToken: 'a',
        refreshToken: 'r',
        expiresAt: new Date(),
      });
      vi.mocked(authService.getUserById).mockResolvedValue({ id: 'u1', status: 'active' });

      await authenticate(mockReq, mockRes, mockNext);

      expect(authService.refreshAccessToken).toHaveBeenCalledWith(
        'refresh-ok',
        expect.objectContaining({ ipAddress: '192.168.1.1', userAgent: 'Mozilla/5.0' })
      );
      expect(mockNext).toHaveBeenCalled();
    });

    it('should return 401 when refresh fails after expired token', async () => {
      mockReq.cookies = { accessToken: 'expired', refreshToken: 'bad-refresh' };

      vi.mocked(authService.verifyAccessToken).mockReturnValue(null);
      vi.mocked(authService.refreshAccessToken).mockRejectedValue(new Error('Refresh failed'));

      await authenticate(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'TOKEN_INVALID' })
      );
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  describe('requirePermission', () => {
    it('should allow user with required permission', async () => {
      mockReq.userId = 'user-123';
      vi.mocked(authService.hasPermission).mockResolvedValue(true);

      const middleware = requirePermission('read:data');
      await middleware(mockReq, mockRes, mockNext);

      expect(authService.hasPermission).toHaveBeenCalledWith('user-123', 'read:data');
      expect(mockNext).toHaveBeenCalled();
      expect(mockRes.status).not.toHaveBeenCalled();
    });

    it('should reject user without required permission', async () => {
      mockReq.userId = 'user-123';
      vi.mocked(authService.hasPermission).mockResolvedValue(false);

      const middleware = requirePermission('admin:write');
      await middleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'Insufficient permissions' });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should reject unauthenticated user', async () => {
      const middleware = requirePermission('read:data');
      await middleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'Authentication required' });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should handle permission check errors', async () => {
      mockReq.userId = 'user-123';
      vi.mocked(authService.hasPermission).mockRejectedValue(new Error('Permission error'));

      const middleware = requirePermission('read:data');
      await middleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'Authorization failed' });
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  describe('requireRole', () => {
    it('should allow user with matching role', async () => {
      mockReq.user = { id: 'user-123', role: 'admin' };

      const middleware = requireRole('admin');
      await middleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(mockRes.status).not.toHaveBeenCalled();
    });

    it('should allow user with one of multiple allowed roles', async () => {
      mockReq.user = { id: 'user-123', role: 'editor' };

      const middleware = requireRole('admin', 'editor', 'viewer');
      await middleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalled();
    });

    it('should reject user with insufficient role', async () => {
      mockReq.user = { id: 'user-123', role: 'viewer' };

      const middleware = requireRole('admin', 'editor');
      await middleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'Insufficient role' });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should reject unauthenticated user', async () => {
      const middleware = requireRole('admin');
      await middleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'Authentication required' });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should reject user without role field', async () => {
      mockReq.user = { id: 'user-123' };

      const middleware = requireRole('admin');
      await middleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'Authentication required' });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should handle role check errors', async () => {
      mockReq.user = { id: 'user-123', role: 'admin' };
      mockNext.mockImplementation(() => {
        throw new Error('Role error');
      });

      const middleware = requireRole('admin');
      await middleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'Authorization failed' });
    });
  });
});
