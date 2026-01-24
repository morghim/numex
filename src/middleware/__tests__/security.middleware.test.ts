/**
 * Unit Tests for Security Middleware
 * Tests security headers, rate limiting, CORS, and sanitization
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { configureCORS, sanitizeInput } from '../security.middleware';

describe('Security Middleware', () => {
  describe('configureCORS', () => {
    let mockReq: any;
    let mockRes: any;
    let mockNext: any;

    beforeEach(() => {
      mockReq = {
        headers: {},
        method: 'GET',
      };
      mockRes = {
        setHeader: vi.fn(),
        sendStatus: vi.fn(),
      };
      mockNext = vi.fn();
    });

    it('should set CORS headers for allowed origin', () => {
      const allowedOrigins = ['https://example.com', 'https://app.example.com'];
      mockReq.headers.origin = 'https://example.com';

      const middleware = configureCORS(allowedOrigins);
      middleware(mockReq, mockRes, mockNext);

      expect(mockRes.setHeader).toHaveBeenCalledWith(
        'Access-Control-Allow-Origin',
        'https://example.com'
      );
      expect(mockRes.setHeader).toHaveBeenCalledWith('Access-Control-Allow-Credentials', 'true');
      expect(mockRes.setHeader).toHaveBeenCalledWith(
        'Access-Control-Allow-Methods',
        'GET, POST, PUT, DELETE, PATCH, OPTIONS'
      );
      expect(mockRes.setHeader).toHaveBeenCalledWith(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Requested-With'
      );
      expect(mockNext).toHaveBeenCalled();
    });

    it('should not set CORS headers for disallowed origin', () => {
      const allowedOrigins = ['https://example.com'];
      mockReq.headers.origin = 'https://malicious.com';

      const middleware = configureCORS(allowedOrigins);
      middleware(mockReq, mockRes, mockNext);

      expect(mockRes.setHeader).not.toHaveBeenCalled();
      expect(mockNext).toHaveBeenCalled();
    });

    it('should handle OPTIONS preflight request', () => {
      const allowedOrigins = ['https://example.com'];
      mockReq.headers.origin = 'https://example.com';
      mockReq.method = 'OPTIONS';

      const middleware = configureCORS(allowedOrigins);
      middleware(mockReq, mockRes, mockNext);

      expect(mockRes.setHeader).toHaveBeenCalled();
      expect(mockRes.sendStatus).toHaveBeenCalledWith(200);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should handle array origin header', () => {
      const allowedOrigins = ['https://example.com'];
      mockReq.headers.origin = ['https://example.com', 'https://other.com'];

      const middleware = configureCORS(allowedOrigins);
      middleware(mockReq, mockRes, mockNext);

      expect(mockRes.setHeader).toHaveBeenCalledWith(
        'Access-Control-Allow-Origin',
        'https://example.com'
      );
      expect(mockNext).toHaveBeenCalled();
    });

    it('should handle missing origin header', () => {
      const allowedOrigins = ['https://example.com'];

      const middleware = configureCORS(allowedOrigins);
      middleware(mockReq, mockRes, mockNext);

      expect(mockRes.setHeader).not.toHaveBeenCalled();
      expect(mockNext).toHaveBeenCalled();
    });

    it('should allow multiple origins', () => {
      const allowedOrigins = [
        'https://example.com',
        'https://app.example.com',
        'http://localhost:3000',
      ];

      mockReq.headers.origin = 'http://localhost:3000';

      const middleware = configureCORS(allowedOrigins);
      middleware(mockReq, mockRes, mockNext);

      expect(mockRes.setHeader).toHaveBeenCalledWith(
        'Access-Control-Allow-Origin',
        'http://localhost:3000'
      );
    });
  });

  describe('sanitizeInput', () => {
    let mockReq: any;
    let mockRes: any;
    let mockNext: any;

    beforeEach(() => {
      mockReq = {
        body: {},
        query: {},
      };
      mockRes = {};
      mockNext = vi.fn();
    });

    it('should remove script tags from body', () => {
      mockReq.body = {
        message: '<script>alert("xss")</script>Hello',
      };

      sanitizeInput(mockReq, mockRes, mockNext);

      expect(mockReq.body.message).toBe('Hello');
      expect(mockNext).toHaveBeenCalled();
    });

    it('should remove javascript: protocol', () => {
      mockReq.body = {
        link: 'javascript:alert("xss")',
      };

      sanitizeInput(mockReq, mockRes, mockNext);

      expect(mockReq.body.link).toBe('alert("xss")');
      expect(mockNext).toHaveBeenCalled();
    });

    it('should remove event handlers', () => {
      mockReq.body = {
        html: '<div onclick="malicious()">Click me</div>',
      };

      sanitizeInput(mockReq, mockRes, mockNext);

      expect(mockReq.body.html).not.toContain('onclick');
      expect(mockReq.body.html).toContain('Click me');
    });

    it('should sanitize nested objects', () => {
      mockReq.body = {
        user: {
          name: '<script>alert("xss")</script>John',
          profile: {
            bio: 'javascript:alert("bio")',
          },
        },
      };

      sanitizeInput(mockReq, mockRes, mockNext);

      expect(mockReq.body.user.name).toBe('John');
      expect(mockReq.body.user.profile.bio).toBe('alert("bio")');
    });

    it('should sanitize arrays', () => {
      mockReq.body = {
        items: ['<script>test</script>Item 1', 'Item 2'],
      };

      sanitizeInput(mockReq, mockRes, mockNext);

      expect(mockReq.body.items[0]).toBe('Item 1');
      expect(mockReq.body.items[1]).toBe('Item 2');
    });

    it('should sanitize query parameters', () => {
      mockReq.query = {
        search: '<script>alert("xss")</script>search term',
      };

      sanitizeInput(mockReq, mockRes, mockNext);

      expect(mockReq.query.search).toBe('search term');
    });

    it('should handle non-string values', () => {
      mockReq.body = {
        number: 123,
        boolean: true,
        null: null,
        undefined: undefined,
      };

      sanitizeInput(mockReq, mockRes, mockNext);

      expect(mockReq.body.number).toBe(123);
      expect(mockReq.body.boolean).toBe(true);
      expect(mockReq.body.null).toBe(null);
      expect(mockReq.body.undefined).toBe(undefined);
    });

    it('should preserve safe HTML', () => {
      mockReq.body = {
        content: '<p>This is <strong>bold</strong> text</p>',
      };

      sanitizeInput(mockReq, mockRes, mockNext);

      // Should preserve non-script tags
      expect(mockReq.body.content).toContain('<p>');
      expect(mockReq.body.content).toContain('<strong>');
    });

    it('should handle empty body and query', () => {
      mockReq.body = null;
      mockReq.query = null;

      sanitizeInput(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalled();
    });

    it('should remove multiple script tags', () => {
      mockReq.body = {
        content: '<script>a</script>Text<script>b</script>More',
      };

      sanitizeInput(mockReq, mockRes, mockNext);

      expect(mockReq.body.content).toBe('TextMore');
    });

    it('should be case insensitive for script tags', () => {
      mockReq.body = {
        content: '<SCRIPT>alert("xss")</SCRIPT>Text',
      };

      sanitizeInput(mockReq, mockRes, mockNext);

      expect(mockReq.body.content).toBe('Text');
    });

    it('should handle complex nested structures', () => {
      mockReq.body = {
        data: {
          items: [
            {
              name: '<script>test</script>Item',
              tags: ['<script>tag1</script>tag', 'tag2'],
            },
          ],
        },
      };

      sanitizeInput(mockReq, mockRes, mockNext);

      expect(mockReq.body.data.items[0].name).toBe('Item');
      expect(mockReq.body.data.items[0].tags[0]).toBe('tag');
      expect(mockReq.body.data.items[0].tags[1]).toBe('tag2');
    });
  });
});
