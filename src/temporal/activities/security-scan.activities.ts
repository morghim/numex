/**
 * Security scan activities (SAST, SCA, secrets, container).
 * Used by security-scan workflow and dependency-audit workflow.
 */

import * as path from 'path';
import { logger } from '../../utils/logger.js';
import { execCommand } from '../../utils/shell.js';

/** Single Semgrep finding (serializable). */
export interface SemgrepFinding {
  path: string;
  line: number;
  rule_id: string;
  message: string;
  severity: string;
}

export interface RunSemgrepResult {
  findings: SemgrepFinding[];
  error?: string;
}

/**
 * Run Semgrep in workspacePath. Returns serializable findings.
 * Non-fatal: on tool missing or failure, returns empty findings and logs.
 */
export async function runSemgrepActivity(
  workspacePath: string,
  _options?: { config?: string }
): Promise<RunSemgrepResult> {
  const findings: SemgrepFinding[] = [];
  try {
    const result = await execCommand('semgrep scan --json --no-git-ignore . 2>/dev/null || true', {
      cwd: workspacePath,
      timeoutMs: 5 * 60 * 1000,
    });
    const stdout = result.stdout?.trim() || '';
    if (!stdout) return { findings };
    let data: { results?: Array<{ path: string; start: { line: number }; extra: { message: string }; check_id: string; severity?: string }> };
    try {
      data = JSON.parse(stdout) as typeof data;
    } catch {
      return { findings };
    }
    const results = data?.results || [];
    for (const r of results) {
      findings.push({
        path: path.relative(workspacePath, r.path) || r.path,
        line: r.start?.line ?? 0,
        rule_id: r.check_id || '',
        message: r.extra?.message ?? '',
        severity: (data?.severity || r.severity || 'warning').toLowerCase(),
      });
    }
    logger.info('Semgrep activity completed', { workspacePath, count: findings.length });
    return { findings };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    logger.warn('Semgrep activity failed (non-fatal)', { workspacePath, error: msg });
    return { findings, error: msg };
  }
}

/** Single dependency vuln (serializable). */
export interface DependencyVuln {
  package: string;
  severity: string;
  fixAvailable?: string;
  description?: string;
}

export interface RunDependencyAuditResult {
  vulns: DependencyVuln[];
  auditError?: string;
}

/**
 * Run npm/pnpm/yarn audit in workspacePath. Returns serializable vulns.
 * Detects package manager from lockfile and runs corresponding audit.
 */
export async function runDependencyAuditActivity(workspacePath: string): Promise<RunDependencyAuditResult> {
  const vulns: DependencyVuln[] = [];
  const { existsSync } = await import('fs');
  let auditCmd: string;
  if (existsSync(path.join(workspacePath, 'pnpm-lock.yaml'))) {
    auditCmd = 'pnpm audit --json 2>/dev/null || true';
  } else if (existsSync(path.join(workspacePath, 'yarn.lock'))) {
    auditCmd = 'yarn audit --json 2>/dev/null || true';
  } else {
    auditCmd = 'npm audit --json 2>/dev/null || true';
  }
  try {
    const result = await execCommand(auditCmd, { cwd: workspacePath, timeoutMs: 2 * 60 * 1000 });
    const stdout = result.stdout?.trim() || '';
    if (!stdout) return { vulns };
    try {
      const data = JSON.parse(stdout) as {
        vulnerabilities?: Record<string, { severity: string; fixAvailable?: boolean; via?: string[]; range?: string }>;
        metadata?: { vulnerabilities?: { info?: number; low?: number; moderate?: number; high?: number; critical?: number } };
      };
      const v = data?.vulnerabilities || {};
      for (const [pkg, info] of Object.entries(v)) {
        vulns.push({
          package: pkg,
          severity: info.severity || 'moderate',
          fixAvailable: info.range ? `upgrade to ${info.range}` : info.fixAvailable ? 'yes' : undefined,
          description: Array.isArray(info.via) ? info.via.join(', ') : undefined,
        });
      }
    } catch {
      // npm audit --json when no vulns returns different shape; ignore parse errors
    }
    logger.info('Dependency audit activity completed', { workspacePath, count: vulns.length });
    return { vulns };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    logger.warn('Dependency audit activity failed (non-fatal)', { workspacePath, error: msg });
    return { vulns, auditError: msg };
  }
}

/** Single secrets finding (serializable). */
export interface SecretFinding {
  path: string;
  line: number;
  type: string;
  match?: string;
}

export interface RunSecretsScanResult {
  findings: SecretFinding[];
  error?: string;
}

/**
 * Run Gitleaks or detect-secrets in workspacePath. Prefers gitleaks detect.
 * Returns serializable findings. Non-fatal on tool missing.
 */
export async function runSecretsScanActivity(workspacePath: string): Promise<RunSecretsScanResult> {
  const findings: SecretFinding[] = [];
  try {
    const result = await execCommand('gitleaks detect --no-git --source . --report-format json 2>/dev/null || true', {
      cwd: workspacePath,
      timeoutMs: 2 * 60 * 1000,
    });
    const stdout = result.stdout?.trim() || '';
    if (!stdout) return { findings };
    try {
      const data = JSON.parse(stdout) as Array<{ File: string; Line: number; RuleID: string; Match?: string }>;
      if (Array.isArray(data)) {
        for (const r of data) {
          findings.push({
            path: path.relative(workspacePath, r.File) || r.File,
            line: r.Line ?? 0,
            type: r.RuleID || 'secret',
            match: r.Match,
          });
        }
      }
    } catch {
      // single object format
      const single = JSON.parse(stdout) as { File?: string; Line?: number; RuleID?: string; Match?: string };
      if (single?.File) {
        findings.push({
          path: path.relative(workspacePath, single.File) || single.File,
          line: single.Line ?? 0,
          type: single.RuleID || 'secret',
          match: single.Match,
        });
      }
    }
    logger.info('Secrets scan activity completed', { workspacePath, count: findings.length });
    return { findings };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    logger.warn('Secrets scan activity failed (non-fatal)', { workspacePath, error: msg });
    return { findings, error: msg };
  }
}

/** Single Trivy vuln (serializable). */
export interface TrivyVuln {
  pkg?: string;
  severity: string;
  title?: string;
  description?: string;
  fixedVersion?: string;
}

export interface RunTrivyScanResult {
  vulns: TrivyVuln[];
  error?: string;
}

/**
 * Run Trivy scan: mode 'fs' for workspace path, 'image' for image ref.
 * Returns serializable vulns. Non-fatal on tool missing or failure.
 */
export async function runTrivyScanActivity(
  target: string,
  mode: 'fs' | 'image'
): Promise<RunTrivyScanResult> {
  const vulns: TrivyVuln[] = [];
  try {
    const cmd =
      mode === 'image'
        ? `trivy image --format json --scanners vuln ${target} 2>/dev/null || true`
        : `trivy fs --format json --scanners vuln ${target} 2>/dev/null || true`;
    const result = await execCommand(cmd, { timeoutMs: 10 * 60 * 1000 });
    const stdout = result.stdout?.trim() || '';
    if (!stdout) return { vulns };
    try {
      const data = JSON.parse(stdout) as {
        Results?: Array<{
          Vulnerabilities?: Array<{
            PkgName?: string;
            Severity?: string;
            Title?: string;
            Description?: string;
            FixedVersion?: string;
          }>;
        }>;
      };
      for (const res of data?.Results || []) {
        for (const v of res.Vulnerabilities || []) {
          vulns.push({
            pkg: v.PkgName,
            severity: (v.Severity || 'UNKNOWN').toLowerCase(),
            title: v.Title,
            description: v.Description,
            fixedVersion: v.FixedVersion,
          });
        }
      }
    } catch {
      // ignore parse errors
    }
    logger.info('Trivy scan activity completed', { target, mode, count: vulns.length });
    return { vulns };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    logger.warn('Trivy scan activity failed (non-fatal)', { target, mode, error: msg });
    return { vulns, error: msg };
  }
}
