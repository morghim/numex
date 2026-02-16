/**
 * Learning Loop: auto-rule derivation helpers (pure functions)
 */

import type { ReviewFeedbackInput } from './learning-loop.types.js';

/** Normalize error/lint pattern to first line, trimmed (for rule deduplication). */
export function normalizeErrorPatternForRule(pattern: string, maxLength = 200): string | null {
  const normalized = pattern.split('\n')[0].slice(0, maxLength).trim();
  return normalized || null;
}

export function deriveRuleConfidence(occurrences: number, severity: string): number {
  const severityBase: Record<string, number> = {
    critical: 0.85,
    high: 0.75,
    medium: 0.65,
    low: 0.55,
    info: 0.5,
  };
  const base = severityBase[severity?.toLowerCase()] ?? 0.55;
  const gain = Math.min(0.3, occurrences * 0.03);
  return Math.min(0.99, Number((base + gain).toFixed(3)));
}

export function deriveRulePriority(severity: string, issueType: string): number {
  const sev = severity?.toLowerCase();
  const severityScore =
    sev === 'critical' ? 95 :
    sev === 'high' ? 85 :
    sev === 'medium' ? 70 :
    sev === 'low' ? 55 : 50;

  const type = issueType?.toLowerCase() || '';
  if (type.includes('security')) return Math.max(severityScore, 95);
  if (type.includes('build') || type.includes('correct')) return Math.max(severityScore, 80);
  if (type.includes('style') || type.includes('lint')) return Math.min(severityScore, 65);
  return severityScore;
}

export function deriveConflictDomain(issueType: string, severity: string): 'security' | 'correctness' | 'style' {
  const type = issueType?.toLowerCase() || '';
  if (type.includes('security')) return 'security';
  if (type.includes('lint') || type.includes('style')) return 'style';
  if (severity?.toLowerCase() === 'critical' && type.includes('auth')) return 'security';
  return 'correctness';
}

export function generateRuleContent(
  feedback: ReviewFeedbackInput,
  occurrenceCount: number
): string {
  return [
    '---',
    `description: Auto-generated rule - ${feedback.issueType}`,
    `globs: "${feedback.file.split('.').pop() ? `**/*.${feedback.file.split('.').pop()}` : '**/*'}"`,
    'alwaysApply: false',
    '---',
    `# ${feedback.issueType}`,
    '',
    `## Rule (${feedback.severity})`,
    feedback.description,
    '',
    `> This rule was auto-generated from ${occurrenceCount} PR review findings.`,
  ].join('\n');
}
