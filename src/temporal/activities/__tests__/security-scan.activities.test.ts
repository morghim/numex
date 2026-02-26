/**
 * Unit tests for security-scan activities (Semgrep, dependency audit, secrets, Trivy).
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as shellUtil from '../../../utils/shell.js';

vi.mock('../../../utils/shell.js', () => ({
  execCommand: vi.fn(),
}));

import {
  runSemgrepActivity,
  runDependencyAuditActivity,
  runSecretsScanActivity,
  runTrivyScanActivity,
} from '../security-scan.activities.js';

describe('security-scan.activities', () => {
  const workspacePath = '/tmp/workspace';

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('runSemgrepActivity', () => {
    it('returns empty findings when stdout is empty', async () => {
      vi.mocked(shellUtil.execCommand).mockResolvedValue({ stdout: '', stderr: '' });
      const result = await runSemgrepActivity(workspacePath);
      expect(result.findings).toEqual([]);
      expect(result.error).toBeUndefined();
    });

    it('parses Semgrep JSON and returns findings with per-result severity', async () => {
      const stdout = JSON.stringify({
        results: [
          {
            path: '/tmp/workspace/src/foo.js',
            start: { line: 10 },
            extra: { message: 'Possible XSS' },
            check_id: 'rule-xss',
            severity: 'ERROR',
          },
          {
            path: '/tmp/workspace/lib/bar.js',
            start: { line: 5 },
            extra: { message: 'Hardcoded secret' },
            check_id: 'rule-secret',
          },
        ],
      });
      vi.mocked(shellUtil.execCommand).mockResolvedValue({ stdout, stderr: '' });
      const result = await runSemgrepActivity(workspacePath);
      expect(result.findings).toHaveLength(2);
      expect(result.findings![0]).toMatchObject({
        path: 'src/foo.js',
        line: 10,
        rule_id: 'rule-xss',
        message: 'Possible XSS',
        severity: 'error',
      });
      expect(result.findings![1].severity).toBe('warning');
    });

    it('returns empty findings and no throw on invalid JSON', async () => {
      vi.mocked(shellUtil.execCommand).mockResolvedValue({ stdout: 'not json', stderr: '' });
      const result = await runSemgrepActivity(workspacePath);
      expect(result.findings).toEqual([]);
    });

    it('returns findings and error on exec failure', async () => {
      vi.mocked(shellUtil.execCommand).mockRejectedValue(new Error('semgrep not found'));
      const result = await runSemgrepActivity(workspacePath);
      expect(result.findings).toEqual([]);
      expect(result.error).toContain('semgrep not found');
    });
  });

  describe('runDependencyAuditActivity', () => {
    it('returns empty vulns when stdout is empty', async () => {
      vi.mocked(shellUtil.execCommand).mockResolvedValue({ stdout: '', stderr: '' });
      const result = await runDependencyAuditActivity(workspacePath);
      expect(result.vulns).toEqual([]);
    });

    it('parses npm audit JSON and returns vulns', async () => {
      const stdout = JSON.stringify({
        vulnerabilities: {
          'lodash': { severity: 'high', fixAvailable: true, via: ['CVE-123'], range: '4.17.21' },
          'minimist': { severity: 'moderate', fixAvailable: false },
        },
      });
      vi.mocked(shellUtil.execCommand).mockResolvedValue({ stdout, stderr: '' });
      const result = await runDependencyAuditActivity(workspacePath);
      expect(result.vulns.length).toBeGreaterThanOrEqual(1);
      expect(result.vulns.some((v) => v.package === 'lodash' && v.severity === 'high')).toBe(true);
    });

    it('returns vulns and auditError on exec failure', async () => {
      vi.mocked(shellUtil.execCommand).mockRejectedValue(new Error('npm not found'));
      const result = await runDependencyAuditActivity(workspacePath);
      expect(result.vulns).toEqual([]);
      expect(result.auditError).toBeDefined();
    });
  });

  describe('runSecretsScanActivity', () => {
    it('returns empty findings when stdout is empty', async () => {
      vi.mocked(shellUtil.execCommand).mockResolvedValue({ stdout: '', stderr: '' });
      const result = await runSecretsScanActivity(workspacePath);
      expect(result.findings).toEqual([]);
    });

    it('parses gitleaks array JSON and returns findings', async () => {
      const stdout = JSON.stringify([
        { File: '/tmp/workspace/.env', Line: 1, RuleID: 'generic-api-key', Match: 'sk-xxx' },
      ]);
      vi.mocked(shellUtil.execCommand).mockResolvedValue({ stdout, stderr: '' });
      const result = await runSecretsScanActivity(workspacePath);
      expect(result.findings).toHaveLength(1);
      expect(result.findings![0]).toMatchObject({
        path: '.env',
        line: 1,
        type: 'generic-api-key',
        match: 'sk-xxx',
      });
    });

    it('returns findings and error on exec failure', async () => {
      vi.mocked(shellUtil.execCommand).mockRejectedValue(new Error('gitleaks not found'));
      const result = await runSecretsScanActivity(workspacePath);
      expect(result.findings).toEqual([]);
      expect(result.error).toContain('gitleaks not found');
    });
  });

  describe('runTrivyScanActivity', () => {
    it('returns empty vulns when stdout is empty', async () => {
      vi.mocked(shellUtil.execCommand).mockResolvedValue({ stdout: '', stderr: '' });
      const result = await runTrivyScanActivity('ghcr.io/owner/repo:latest', 'image');
      expect(result.vulns).toEqual([]);
    });

    it('parses Trivy JSON and returns vulns for image mode', async () => {
      const stdout = JSON.stringify({
        Results: [
          {
            Vulnerabilities: [
              {
                PkgName: 'openssl',
                Severity: 'HIGH',
                Title: 'CVE-2023-123',
                FixedVersion: '1.1.2',
              },
            ],
          },
        ],
      });
      vi.mocked(shellUtil.execCommand).mockResolvedValue({ stdout, stderr: '' });
      const result = await runTrivyScanActivity('ghcr.io/owner/repo:sha', 'image');
      expect(result.vulns).toHaveLength(1);
      expect(result.vulns![0]).toMatchObject({
        pkg: 'openssl',
        severity: 'high',
        title: 'CVE-2023-123',
        fixedVersion: '1.1.2',
      });
    });

    it('calls trivy fs for fs mode', async () => {
      vi.mocked(shellUtil.execCommand).mockResolvedValue({ stdout: '{}', stderr: '' });
      await runTrivyScanActivity(workspacePath, 'fs');
      expect(shellUtil.execCommand).toHaveBeenCalledWith(
        expect.stringContaining('trivy fs'),
        expect.any(Object)
      );
    });

    it('returns vulns and error on exec failure', async () => {
      vi.mocked(shellUtil.execCommand).mockRejectedValue(new Error('trivy not found'));
      const result = await runTrivyScanActivity('image:tag', 'image');
      expect(result.vulns).toEqual([]);
      expect(result.error).toContain('trivy not found');
    });
  });
});
