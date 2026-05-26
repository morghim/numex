/**
 * Test Utilities
 * Shared utilities for API route testing
 */

import { NextFunction } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware.js';
import { vi } from 'vitest';

export interface MockRequest {
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
  params?: Record<string, string>;
  headers?: Record<string, string | string[] | undefined>;
  cookies?: unknown;
  userId?: string;
  user?: unknown;
  [key: string]: unknown;
}

export interface MockResponse {
  status: (code: number) => MockResponse;
  json: (body: unknown) => MockResponse;
  send: (body?: unknown) => MockResponse;
  sendStatus: (code: number) => MockResponse;
  setHeader: (name: string, value: string | string[]) => MockResponse;
  statusCode?: number;
  headersSent?: boolean;
  writableEnded?: boolean;
  finished?: boolean;
  [key: string]: unknown;
}

export function createMockRequest(overrides: Partial<MockRequest> = {}): MockRequest {
  return {
    body: {},
    query: {},
    params: {},
    headers: {},
    cookies: {},
    ...overrides,
  };
}

export function createMockResponse(): MockResponse {
  const res: MockResponse = {
    status: vi.fn().mockReturnThis() as unknown as (code: number) => MockResponse,
    json: vi.fn().mockReturnThis() as unknown as (body: unknown) => MockResponse,
    send: vi.fn().mockReturnThis() as unknown as (body?: unknown) => MockResponse,
    sendStatus: vi.fn().mockReturnThis() as unknown as (code: number) => MockResponse,
    setHeader: vi.fn().mockReturnThis() as unknown as (name: string, value: string | string[]) => MockResponse,
    statusCode: 200,
    headersSent: false,
    writableEnded: false,
    finished: false,
  };
  return res;
}

export function createMockNext(): NextFunction {
  return vi.fn() as NextFunction;
}

export function createAuthenticatedRequest(
  userId: string = 'test-user-id',
  user: unknown = { id: userId, status: 'active' }
): AuthenticatedRequest {
  return {
    ...createMockRequest(),
    userId,
    user,
  } as AuthenticatedRequest;
}
