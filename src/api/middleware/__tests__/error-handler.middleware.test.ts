/**
 * Unit tests for error-handler middleware (errorHandler, ApiError, asyncHandler)
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Request, Response } from 'express';
import { ZodError } from 'zod';
import { errorHandler, ApiError, asyncHandler } from '../error-handler.middleware.js';

vi.mock('../../../utils/logger.js', () => ({
  logger: { error: vi.fn() },
}));

describe('error-handler.middleware', () => {
  let mockReq: Partial<Request>;
  let mockRes: Partial<Response>;
  const originalEnv = process.env.NODE_ENV;

  beforeEach(() => {
    mockReq = { path: '/test', method: 'GET', body: {}, ip: '127.0.0.1', socket: { remoteAddress: '127.0.0.1' } };
    mockRes = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis(),
    };
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    process.env.NODE_ENV = originalEnv;
    vi.restoreAllMocks();
  });

  describe('errorHandler', () => {
    it('omits stack in response when NODE_ENV is production', () => {
      process.env.NODE_ENV = 'production';
      const err = new Error('Server error');
      errorHandler(err, mockReq as Request, mockRes as Response, vi.fn());
      expect(mockRes.status).toHaveBeenCalledWith(500);
      const payload = (mockRes.json as ReturnType<typeof vi.fn>).mock.calls[0][0];
      expect(payload.stack).toBeUndefined();
      expect(payload.error).toBe('Internal server error');
    });

    it('includes stack in response when NODE_ENV is development (ZodError)', () => {
      process.env.NODE_ENV = 'development';
      const zodErr = new ZodError([{ path: ['x'], message: 'bad', code: 'invalid_type' }]);
      errorHandler(zodErr, mockReq as Request, mockRes as Response, vi.fn());
      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'Validation failed',
          code: 'VALIDATION_ERROR',
          stack: expect.any(String),
        })
      );
    });

    it('includes stack in response when NODE_ENV is development (ApiError)', () => {
      process.env.NODE_ENV = 'development';
      const apiErr = new ApiError('Not found', 404, 'NOT_FOUND');
      errorHandler(apiErr, mockReq as Request, mockRes as Response, vi.fn());
      expect(mockRes.status).toHaveBeenCalledWith(404);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'Not found',
          code: 'NOT_FOUND',
          stack: expect.any(String),
        })
      );
    });

    it('includes stack in response when NODE_ENV is development (unknown error)', () => {
      process.env.NODE_ENV = 'development';
      const err = new Error('Something broke');
      errorHandler(err, mockReq as Request, mockRes as Response, vi.fn());
      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'Internal server error',
          message: 'Something broke',
          stack: expect.any(String),
        })
      );
    });
  });

  describe('asyncHandler', () => {
    it('forwards async errors to next', async () => {
      const next = vi.fn();
      const handler = asyncHandler(async () => {
        throw new Error('async fail');
      });
      handler(mockReq as Request, mockRes as Response, next);
      await new Promise((r) => setImmediate(r));
      expect(next).toHaveBeenCalledWith(expect.any(Error));
      expect((next.mock.calls[0][0] as Error).message).toBe('async fail');
    });
  });

  describe('ApiError', () => {
    it('creates error with statusCode and code', () => {
      const err = new ApiError('Bad request', 400, 'BAD_REQUEST', { field: 'x' });
      expect(err.message).toBe('Bad request');
      expect(err.statusCode).toBe(400);
      expect(err.code).toBe('BAD_REQUEST');
      expect(err.details).toEqual({ field: 'x' });
    });
  });
});
