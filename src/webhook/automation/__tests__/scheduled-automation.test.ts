/**
 * Tests for scheduled automation stub (Phase 3).
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { runScheduledAutomation } from '../scheduled-automation.js';
import { getWorkspaceAutomationConfig } from '../workspace-config.js';

vi.mock('../workspace-config.js', () => ({
  getWorkspaceAutomationConfig: vi.fn(),
}));

describe('runScheduledAutomation', () => {
  beforeEach(() => {
    vi.mocked(getWorkspaceAutomationConfig).mockReset();
  });

  it('returns ran: false when workspacePath is empty', async () => {
    const result = await runScheduledAutomation({});
    expect(result).toEqual({ ran: false, message: 'No workspace path' });
    expect(getWorkspaceAutomationConfig).not.toHaveBeenCalled();
  });

  it('returns ran: false when workspacePath is blank', async () => {
    const result = await runScheduledAutomation({ workspacePath: '   ' });
    expect(result).toEqual({ ran: false, message: 'No workspace path' });
  });

  it('returns ran: true and placeholder message when workspacePath is set', async () => {
    vi.mocked(getWorkspaceAutomationConfig).mockResolvedValue({
      autoPlanOnIssueOpen: true,
      autoReviewOnPR: false,
    } as any);

    const result = await runScheduledAutomation({
      workspacePath: '/my/workspace',
      kind: 'nightly',
    });

    expect(result.ran).toBe(true);
    expect(result.message).toContain('Scheduled automation');
    expect(result.message).toContain('nightly');
    expect(result.message).toContain('placeholder');
    expect(getWorkspaceAutomationConfig).toHaveBeenCalledWith('/my/workspace');
  });

  it('defaults kind to manual', async () => {
    vi.mocked(getWorkspaceAutomationConfig).mockResolvedValue({} as any);
    const result = await runScheduledAutomation({ workspacePath: '/ws' });
    expect(result.message).toContain('manual');
  });
});
