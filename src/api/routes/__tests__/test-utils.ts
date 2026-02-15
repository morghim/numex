/**
 * Test Utilities
 * Shared utilities for API route testing
 */

import { Request, Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware.js';
import { vi } from 'vitest';

export interface MockRequest extends Partial<Request> {
  body?: any;
  query?: any;
  params?: any;
  headers?: any;
  cookies?: any;
  userId?: string;
  user?: any;
}

export interface MockResponse {
  status: (code: number) => MockResponse;
  json: (body: any) => MockResponse;
  send: (body?: any) => MockResponse;
  sendStatus: (code: number) => MockResponse;
  setHeader: (name: string, value: string | string[]) => MockResponse;
  statusCode?: number;
  headersSent?: boolean;
  writableEnded?: boolean;
  finished?: boolean;
  [key: string]: any;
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
    status: vi.fn().mockReturnThis() as (code: number) => MockResponse,
    json: vi.fn().mockReturnThis() as (body: any) => MockResponse,
    send: vi.fn().mockReturnThis() as (body?: any) => MockResponse,
    sendStatus: vi.fn().mockReturnThis() as (code: number) => MockResponse,
    setHeader: vi.fn().mockReturnThis() as (name: string, value: string | string[]) => MockResponse,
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
  user: any = { id: userId, status: 'active' }
): AuthenticatedRequest {
  return {
    ...createMockRequest(),
    userId,
    user,
  } as AuthenticatedRequest;
}
