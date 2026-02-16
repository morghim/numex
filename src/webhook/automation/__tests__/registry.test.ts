/// <reference path="../../../vitest.d.ts" />
/**
 * Unit tests for GitHubEventAutomationRegistry (Issue #88)
 */

import { describe, it, expect, vi } from 'vitest';
import { GitHubEventAutomationRegistry } from '../registry.js';

describe('GitHubEventAutomationRegistry', () => {
  it('should register and return handler by event type', () => {
    const registry = new GitHubEventAutomationRegistry();
    const handler = vi.fn();
    registry.register('pull_request', handler);

    expect(registry.getHandler('pull_request')).toBe(handler);
    expect(registry.getHandler('PULL_REQUEST')).toBe(handler);
    expect(registry.getHandler('unknown')).toBeUndefined();
  });

  it('should handle dispatches to registered handler', async () => {
    const registry = new GitHubEventAutomationRegistry();
    const handler = vi.fn().mockResolvedValue(undefined);
    registry.register('issues', handler);

    const req = { body: {}, headers: {} } as any;
    const res = {} as any;

    const handled = await registry.handle('issues', req, res);

    expect(handled).toBe(true);
    expect(handler).toHaveBeenCalledWith(req, res);
  });

  it('should return false when no handler registered', async () => {
    const registry = new GitHubEventAutomationRegistry();
    const req = {} as any;
    const res = {} as any;

    const handled = await registry.handle('deployment_status', req, res);

    expect(handled).toBe(false);
  });

  it('should report hasHandler correctly', () => {
    const registry = new GitHubEventAutomationRegistry();
    registry.register('workflow_run', vi.fn());

    expect(registry.hasHandler('workflow_run')).toBe(true);
    expect(registry.hasHandler('WORKFLOW_RUN')).toBe(true);
    expect(registry.hasHandler('check_suite')).toBe(false);
  });
});
