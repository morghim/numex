/**
 * Unit Tests for Auth Routes
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import authRoutes from '../auth.routes.js';
import { getSessionInfo } from '../auth.routes.js';
import { authService } from '../../../services/auth.service.js';
import { errorHandler } from '../../middleware/error-handler.middleware.js';

// Mock auth service
vi.mock('../../../services/auth.service.js', () => ({
  authService: {
    login: vi.fn(),
    logout: vi.fn(),
    refreshAccessToken: vi.fn(),
    getUserById: vi.fn(),
  },
}));

// Mock authenticate middleware
vi.mock('../../../middleware/auth.middleware.js', async () => {
  const actual = await vi.importActual('../../../middleware/auth.middleware.js');
  return {
    ...actual,
    authenticate: (req: any, res: any, next: any) => {
      req.userId = 'test-user-id';
      req.user = { id: 'test-user-id', status: 'active' };
      next();
    },
  };
});

// Mock login rate limit so multiple login requests in tests do not get 429
vi.mock('../../../middleware/security.middleware.js', async () => {
  const actual = await vi.importActual('../../../middleware/security.middleware.js');
  return {
    ...actual,
    loginRateLimit: (_req: unknown, _res: unknown, next: () => void) => next(),
  };
});

describe('Auth Routes', () => {
  let app: express.Application;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use('/auth', authRoutes);
    app.use(errorHandler);
    vi.clearAllMocks();
  });

  describe('POST /auth/login', () => {
    it('should login with valid credentials', async () => {
      const mockTokens = {
        accessToken: 'access-token',
        refreshToken: 'refresh-token',
      };
      const mockUser = { id: 'user-1', username: 'testuser', status: 'active' };

      vi.mocked(authService.login).mockResolvedValue({
        user: mockUser,
        tokens: mockTokens,
      });

      const response = await request(app)
        .post('/auth/login')
        .send({ username: 'testuser', password: 'password123' })
        .expect(200);

      expect(response.body).toHaveProperty('user');
      expect(response.body).toHaveProperty('tokens');
      expect(authService.login).toHaveBeenCalledWith(
        { username: 'testuser', password: 'password123' },
        expect.objectContaining({})
      );
    });

    it('passes session info with x-forwarded-for and user-agent to login', async () => {
      vi.mocked(authService.login).mockResolvedValue({
        user: { id: 'u1', username: 'u', status: 'active' },
        tokens: { accessToken: 'a', refreshToken: 'r' },
      });

      await request(app)
        .post('/auth/login')
        .set('x-forwarded-for', '10.0.0.1, 10.0.0.2')
        .set('user-agent', 'TestAgent/1.0')
        .send({ username: 'u', password: 'p' })
        .expect(200);

      expect(authService.login).toHaveBeenCalledWith(
        { username: 'u', password: 'p' },
        expect.objectContaining({ ipAddress: '10.0.0.1', userAgent: 'TestAgent/1.0' })
      );
    });

    it('getSessionInfo uses first element when x-forwarded-for is array', () => {
      const req = {
        headers: { 'x-forwarded-for': ['192.168.1.1', '10.0.0.1'], 'user-agent': ['UA/1'] },
        socket: { remoteAddress: '127.0.0.1' },
      } as any;
      const info = getSessionInfo(req);
      expect(info.ipAddress).toBe('192.168.1.1');
      expect(info.userAgent).toBe('UA/1');
    });

    it('should reject invalid credentials', async () => {
      vi.mocked(authService.login).mockRejectedValue(new Error('Invalid username or password'));

      const response = await request(app)
        .post('/auth/login')
        .send({ username: 'testuser', password: 'wrong' })
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should require username and password', async () => {
      await request(app)
        .post('/auth/login')
        .send({ username: 'testuser' })
        .expect(400);

      await request(app)
        .post('/auth/login')
        .send({ password: 'password123' })
        .expect(400);
    });

    it('should use x-real-ip when x-forwarded-for is not string', async () => {
      vi.mocked(authService.login).mockResolvedValue({
        user: { id: 'u', username: 'u', status: 'active' },
        tokens: { accessToken: 'a', refreshToken: 'r' },
      });
      const res = await request(app)
        .post('/auth/login')
        .set('x-real-ip', '192.168.1.1')
        .send({ username: 'u', password: 'p' })
        .expect(200);
      expect(res.body).toHaveProperty('user');
      expect(authService.login).toHaveBeenCalledWith(
        { username: 'u', password: 'p' },
        expect.objectContaining({ ipAddress: '192.168.1.1' })
      );
    });

    it('should use first element when x-forwarded-for is array', async () => {
      vi.mocked(authService.login).mockResolvedValue({
        user: { id: 'u', username: 'u', status: 'active' },
        tokens: { accessToken: 'a', refreshToken: 'r' },
      });
      const appWithArrayFwd = express();
      appWithArrayFwd.use(express.json());
      appWithArrayFwd.use((req: any, _res, next) => {
        req.headers['x-forwarded-for'] = ['10.0.0.1', '10.0.0.2'];
        next();
      });
      appWithArrayFwd.use('/auth', authRoutes);
      appWithArrayFwd.use(errorHandler);
      const res = await request(appWithArrayFwd)
        .post('/auth/login')
        .send({ username: 'u', password: 'p' })
        .expect(200);
      expect(authService.login).toHaveBeenCalledWith(
        { username: 'u', password: 'p' },
        expect.objectContaining({ ipAddress: '10.0.0.1' })
      );
    });

    it('should use socket.remoteAddress when no x-forwarded-for or x-real-ip', async () => {
      vi.mocked(authService.login).mockResolvedValue({
        user: { id: 'u', username: 'u', status: 'active' },
        tokens: { accessToken: 'a', refreshToken: 'r' },
      });
      const appWithSocket = express();
      appWithSocket.use(express.json());
      appWithSocket.use((req: any, _res, next) => {
        req.socket = { remoteAddress: '127.0.0.1' };
        next();
      });
      appWithSocket.use('/auth', authRoutes);
      appWithSocket.use(errorHandler);
      const res = await request(appWithSocket)
        .post('/auth/login')
        .send({ username: 'u', password: 'p' })
        .expect(200);
      expect(authService.login).toHaveBeenCalledWith(
        { username: 'u', password: 'p' },
        expect.objectContaining({ ipAddress: '127.0.0.1' })
      );
    });

    it('should use first element when x-real-ip is array', async () => {
      vi.mocked(authService.login).mockResolvedValue({
        user: { id: 'u', username: 'u', status: 'active' },
        tokens: { accessToken: 'a', refreshToken: 'r' },
      });
      const appWithArrayRealIp = express();
      appWithArrayRealIp.use(express.json());
      appWithArrayRealIp.use((req: any, _res, next) => {
        req.headers['x-real-ip'] = ['172.16.0.1'];
        next();
      });
      appWithArrayRealIp.use('/auth', authRoutes);
      appWithArrayRealIp.use(errorHandler);
      const res = await request(appWithArrayRealIp)
        .post('/auth/login')
        .send({ username: 'u', password: 'p' })
        .expect(200);
      expect(authService.login).toHaveBeenCalledWith(
        { username: 'u', password: 'p' },
        expect.objectContaining({ ipAddress: '172.16.0.1' })
      );
    });

    it('should pass userAgent from array header when user-agent is array', async () => {
      vi.mocked(authService.login).mockResolvedValue({
        user: { id: 'u', username: 'u', status: 'active' },
        tokens: { accessToken: 'a', refreshToken: 'r' },
      });
      const appWithArrayUa = express();
      appWithArrayUa.use(express.json());
      appWithArrayUa.use((req: any, _res, next) => {
        req.headers['user-agent'] = ['CustomAgent/1.0'];
        next();
      });
      appWithArrayUa.use('/auth', authRoutes);
      appWithArrayUa.use(errorHandler);
      const res = await request(appWithArrayUa)
        .post('/auth/login')
        .send({ username: 'u', password: 'p' })
        .expect(200);
      expect(res.body).toHaveProperty('user');
      expect(authService.login).toHaveBeenCalledWith(
        { username: 'u', password: 'p' },
        expect.objectContaining({ userAgent: 'CustomAgent/1.0' })
      );
    });

    it('getSessionInfo uses realIp when x-real-ip is string', () => {
      const req = {
        headers: { 'x-real-ip': '203.0.113.1', 'user-agent': 'Agent/1' },
        socket: { remoteAddress: undefined },
      } as any;
      const info = getSessionInfo(req);
      expect(info.ipAddress).toBe('203.0.113.1');
      expect(info.userAgent).toBe('Agent/1');
    });

    it('getSessionInfo uses realIp[0] when x-real-ip is array', () => {
      const req = {
        headers: { 'x-real-ip': ['10.0.0.1'], 'user-agent': ['Custom/1'] },
        socket: { remoteAddress: undefined },
      } as any;
      const info = getSessionInfo(req);
      expect(info.ipAddress).toBe('10.0.0.1');
      expect(info.userAgent).toBe('Custom/1');
    });

    it('should pass session info with ip from socket when no forwarded/real-ip headers', async () => {
      vi.mocked(authService.login).mockResolvedValue({
        user: { id: 'u', username: 'u', status: 'active' },
        tokens: { accessToken: 'a', refreshToken: 'r' },
      });
      const res = await request(app)
        .post('/auth/login')
        .send({ username: 'u', password: 'p' })
        .expect(200);
      expect(res.body).toHaveProperty('user');
      const loginCall = vi.mocked(authService.login).mock.calls[0];
      expect(loginCall[0]).toEqual({ username: 'u', password: 'p' });
      expect(loginCall[1]).toHaveProperty('ipAddress');
      expect(typeof loginCall[1].ipAddress === 'string' || loginCall[1].ipAddress === undefined).toBe(true);
    });

    it('uses COOKIE_SAME_SITE when set in production', async () => {
      const origEnv = process.env.NODE_ENV;
      const origCookie = process.env.COOKIE_SAME_SITE;
      process.env.NODE_ENV = 'production';
      process.env.COOKIE_SAME_SITE = 'strict';
      vi.mocked(authService.login).mockResolvedValue({
        user: { id: 'u', username: 'u', status: 'active' },
        tokens: { accessToken: 'a', refreshToken: 'r' },
      });
      try {
        const res = await request(app)
          .post('/auth/login')
          .send({ username: 'u', password: 'p' })
          .expect(200);
        expect(res.headers['set-cookie']).toBeDefined();
      } finally {
        process.env.NODE_ENV = origEnv;
        process.env.COOKIE_SAME_SITE = origCookie;
      }
    });
  });

  describe('POST /auth/logout', () => {
    it('should logout authenticated user', async () => {
      vi.mocked(authService.logout).mockResolvedValue(undefined);

      const response = await request(app)
        .post('/auth/logout')
        .set('Cookie', 'accessToken=valid-token')
        .expect(200);

      expect(response.body).toHaveProperty('message');
      expect(authService.logout).toHaveBeenCalled();
    });

    it('should use Authorization Bearer when no cookie', async () => {
      vi.mocked(authService.logout).mockResolvedValue(undefined);

      await request(app)
        .post('/auth/logout')
        .set('Authorization', 'Bearer bearer-token')
        .expect(200);

      expect(authService.logout).toHaveBeenCalledWith('bearer-token');
    });
  });

  describe('POST /auth/refresh', () => {
    it('should refresh token with valid refresh token', async () => {
      const mockTokens = {
        accessToken: 'new-access-token',
        refreshToken: 'new-refresh-token',
        expiresAt: new Date(),
      };

      vi.mocked(authService.refreshAccessToken).mockResolvedValue(mockTokens);

      const response = await request(app)
        .post('/auth/refresh')
        .set('Cookie', 'refreshToken=valid-refresh-token')
        .expect(200);

      expect(response.body).toHaveProperty('accessToken');
      expect(authService.refreshAccessToken).toHaveBeenCalled();
    });

    it('should reject invalid refresh token', async () => {
      vi.mocked(authService.refreshAccessToken).mockRejectedValue(new Error('Invalid token'));

      const response = await request(app)
        .post('/auth/refresh')
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should accept refresh token from body', async () => {
      vi.mocked(authService.refreshAccessToken).mockResolvedValue({
        accessToken: 'new-access',
        refreshToken: 'new-refresh',
        expiresAt: new Date(),
      });

      const response = await request(app)
        .post('/auth/refresh')
        .send({ refreshToken: 'body-refresh-token' })
        .expect(200);

      expect(response.body.accessToken).toBe('new-access');
      expect(authService.refreshAccessToken).toHaveBeenCalledWith(
        'body-refresh-token',
        expect.any(Object)
      );
    });

    it('should set cookie sameSite from COOKIE_SAME_SITE in production', async () => {
      const origEnv = process.env.NODE_ENV;
      const origCookie = process.env.COOKIE_SAME_SITE;
      process.env.NODE_ENV = 'production';
      process.env.COOKIE_SAME_SITE = 'none';
      vi.mocked(authService.refreshAccessToken).mockResolvedValue({
        accessToken: 'a',
        refreshToken: 'r',
        expiresAt: new Date(),
      });
      try {
        const res = await request(app)
          .post('/auth/refresh')
          .set('Cookie', 'refreshToken=valid')
          .expect(200);
        expect(res.headers['set-cookie']).toBeDefined();
        const setCookie = (Array.isArray(res.headers['set-cookie']) ? res.headers['set-cookie'] : [res.headers['set-cookie']]) as string[];
        expect(setCookie.some((c) => /SameSite=none/i.test(c))).toBe(true);
      } finally {
        process.env.NODE_ENV = origEnv;
        process.env.COOKIE_SAME_SITE = origCookie;
      }
    });
  });

  describe('GET /auth/me', () => {
    it('should return current user', async () => {
      const mockUser = { id: 'test-user-id', username: 'testuser', status: 'active' };
      vi.mocked(authService.getUserById).mockResolvedValue(mockUser);

      const response = await request(app)
        .get('/auth/me')
        .expect(200);

      expect(response.body).toHaveProperty('user');
      expect(response.body.user.id).toBe('test-user-id');
    });

    it('should return 404 when user not found', async () => {
      vi.mocked(authService.getUserById).mockResolvedValue(null);

      const response = await request(app)
        .get('/auth/me')
        .expect(404);

      expect(response.body).toHaveProperty('error');
    });
  });

  describe('PUT /auth/profile', () => {
    it('should update user profile', async () => {
      const response = await request(app)
        .put('/auth/profile')
        .send({ fullName: 'New Name', email: 'new@example.com' })
        .expect(200);

      expect(response.body).toHaveProperty('message');
    });

    it('should return 400 for invalid email', async () => {
      const response = await request(app)
        .put('/auth/profile')
        .send({ email: 'not-an-email' })
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });
  });

  describe('PUT /auth/password', () => {
    it('should return message for password change', async () => {
      const response = await request(app)
        .put('/auth/password')
        .send({
          currentPassword: 'oldpass123',
          newPassword: 'newpass1234',
        })
        .expect(200);

      expect(response.body).toHaveProperty('message');
    });

    it('should return 400 when validation fails', async () => {
      await request(app)
        .put('/auth/password')
        .send({ currentPassword: 'old', newPassword: 'short' })
        .expect(400);
    });
  });
});
