/**
 * Unit tests for validation middleware (validateBody, validateQuery, validateParams)
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { z } from 'zod';
import { validateBody, validateQuery, validateParams } from '../validation.middleware.js';

describe('validation.middleware', () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockReq = { body: {}, query: {}, params: {} };
    mockRes = {};
    mockNext = vi.fn();
  });

  describe('validateBody', () => {
    const schema = z.object({ name: z.string().min(1), count: z.number().optional() });

    it('parses body and calls next()', () => {
      mockReq.body = { name: 'test', count: 5 };
      const mw = validateBody(schema);
      mw(mockReq, mockRes, mockNext);
      expect(mockNext).toHaveBeenCalledWith();
      expect(mockReq.body).toEqual({ name: 'test', count: 5 });
    });

    it('throws ApiError with 400 on ZodError', () => {
      mockReq.body = { name: '' };
      const mw = validateBody(schema);
      expect(() => mw(mockReq, mockRes, mockNext)).toThrow('Validation failed');
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('calls next(error) when parse throws non-ZodError', () => {
      const schemaThatThrows = z.object({ name: z.string() });
      (schemaThatThrows as any).parse = () => {
        throw new Error('custom body error');
      };
      const mw = validateBody(schemaThatThrows);
      mockReq.body = { name: 'test' };
      mw(mockReq, mockRes, mockNext);
      expect(mockNext).toHaveBeenCalledWith(expect.any(Error));
    });
  });

  describe('validateQuery', () => {
    const schema = z.object({ page: z.coerce.number().default(1), q: z.string().optional() });

    it('parses query and calls next()', () => {
      mockReq.query = { page: '2', q: 'search' };
      const mw = validateQuery(schema);
      mw(mockReq, mockRes, mockNext);
      expect(mockNext).toHaveBeenCalledWith();
      expect(mockReq.query.page).toBe(2);
      expect(mockReq.query.q).toBe('search');
    });

    it('throws ApiError with 400 on invalid query', () => {
      mockReq.query = { page: 'not-a-number' };
      const mw = validateQuery(schema);
      expect(() => mw(mockReq, mockRes, mockNext)).toThrow('Invalid query parameters');
    });

    it('calls next(error) when parse throws non-ZodError', () => {
      const schemaThatThrows = z.object({ page: z.number() });
      (schemaThatThrows as any).parse = () => {
        throw new TypeError('custom query error');
      };
      const mw = validateQuery(schemaThatThrows);
      mockReq.query = { page: 1 };
      mw(mockReq, mockRes, mockNext);
      expect(mockNext).toHaveBeenCalledWith(expect.any(TypeError));
    });
  });

  describe('validateParams', () => {
    const schema = z.object({ id: z.string().uuid() });

    it('parses params and calls next()', () => {
      mockReq.params = { id: '550e8400-e29b-41d4-a716-446655440000' };
      const mw = validateParams(schema);
      mw(mockReq, mockRes, mockNext);
      expect(mockNext).toHaveBeenCalledWith();
    });

    it('throws ApiError with 400 on invalid params', () => {
      mockReq.params = { id: 'not-uuid' };
      const mw = validateParams(schema);
      expect(() => mw(mockReq, mockRes, mockNext)).toThrow('Invalid route parameters');
    });

    it('calls next(error) when parse throws non-ZodError', () => {
      const schemaThatThrows = z.object({ id: z.string().uuid() });
      (schemaThatThrows as any).parse = () => {
        throw new Error('custom error');
      };
      const mw = validateParams(schemaThatThrows);
      mockReq.params = { id: '550e8400-e29b-41d4-a716-446655440000' };
      mw(mockReq, mockRes, mockNext);
      expect(mockNext).toHaveBeenCalledWith(expect.any(Error));
    });
  });
});
