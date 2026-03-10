/**
 * Phase 4: Static security analysis of skill content.
 * No execution — only pattern-based checks for dangerous commands and secrets.
 */

import type { SecurityReport } from './skill-discovery/types.js';

const DANGEROUS_PATTERNS: { pattern: RegExp; message: string }[] = [
  { pattern: /\brm\s+-rf\s+/i, message: 'Dangerous command: rm -rf' },
  { pattern: /curl\s+[^|]*\s*\|\s*sh\b/i, message: 'Pipe to shell (curl | sh)' },
  { pattern: /\beval\s*\(/i, message: 'eval() usage' },
  { pattern: /\bchmod\s+[0-7]{3,4}\s+.*\/etc\//i, message: 'chmod on system path' },
  { pattern: />\s*\/etc\//i, message: 'Redirect to system path' },
  { pattern: /\bsudo\s+/i, message: 'sudo in instructions' },
  { pattern: /run\s+as\s+root/i, message: 'Run as root instruction' },
  { pattern: /disable\s+ssl|NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*['"]?0['"]?/i, message: 'Disable SSL' },
];

const SECRET_PATTERNS: RegExp[] = [
  /\b(?:api[_-]?key|apikey|secret|password|token)\s*[:=]\s*['"]?[a-zA-Z0-9_\-]{20,}['"]?/i,
  /\b[A-Za-z0-9+/]{40,}={0,2}\b/,
];

function checkDangerous(content: string): string[] {
  const findings: string[] = [];
  for (const { pattern, message } of DANGEROUS_PATTERNS) {
    if (pattern.test(content)) {
      findings.push(message);
    }
  }
  return findings;
}

function checkSecrets(content: string): string[] {
  const findings: string[] = [];
  for (const pattern of SECRET_PATTERNS) {
    if (pattern.test(content)) {
      findings.push('Possible secret or token in content');
      break;
    }
  }
  return findings;
}

/**
 * Run static security analysis on skill content (Phase 4).
 */
export function analyzeSkillSecurity(content: string): SecurityReport {
  const dangerous = checkDangerous(content);
  const secrets = checkSecrets(content);
  const findings = [...dangerous, ...secrets];

  let level: SecurityReport['level'] = 'low';
  if (dangerous.length > 0 || secrets.length > 0) {
    level = dangerous.length > 0 ? 'high' : 'medium';
  }

  return { level, findings };
}
