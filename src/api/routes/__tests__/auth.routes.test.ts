/**
 * Unit Tests for Auth Routes
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import authRoutes from '../auth.routes.js';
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
  });

  describe('PUT /auth/profile', () => {
    it('should update user profile', async () => {
      const response = await request(app)
        .put('/auth/profile')
        .send({ fullName: 'New Name', email: 'new@example.com' })
        .expect(200);

      expect(response.body).toHaveProperty('message');
    });
  });
});
