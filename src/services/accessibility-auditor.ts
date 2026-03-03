/**
 * Accessibility Auditor: checks SVG designs and brand kits
 * for WCAG compliance, contrast ratios, and best practices.
 */

import chroma from 'chroma-js';

export interface AccessibilityIssue {
  severity: 'error' | 'warning' | 'info';
  rule: string;
  message: string;
  element?: string;
  suggestion?: string;
}

export interface ContrastCheckResult {
  foreground: string;
  background: string;
  ratio: number;
  wcagAA: boolean;
  wcagAAA: boolean;
  largeTextAA: boolean;
}

export interface AccessibilityReport {
  score: number;
  totalChecks: number;
  passed: number;
  failed: number;
  warnings: number;
  issues: AccessibilityIssue[];
  contrastResults: ContrastCheckResult[];
  summary: string;
}

function contrastRatio(color1: string, color2: string): number {
  try {
    return chroma.contrast(color1, color2);
  } catch {
    return 0;
  }
}

function checkContrast(fg: string, bg: string): ContrastCheckResult {
  const ratio = contrastRatio(fg, bg);
  return {
    foreground: fg,
    background: bg,
    ratio: Math.round(ratio * 100) / 100,
    wcagAA: ratio >= 4.5,
    wcagAAA: ratio >= 7,
    largeTextAA: ratio >= 3,
  };
}

function extractColors(svgContent: string): string[] {
  const hexPattern = /#(?:[0-9a-fA-F]{3}){1,2}\b/g;
  const colors: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = hexPattern.exec(svgContent)) !== null) {
    const normalized = m[0].toLowerCase();
    if (!colors.includes(normalized)) colors.push(normalized);
  }

  const rgbPattern = /rgb\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\)/gi;
  while ((m = rgbPattern.exec(svgContent)) !== null) {
    if (!colors.includes(m[0])) colors.push(m[0]);
  }

  return colors;
}

function parseFontSize(value: string): number | null {
  const pxMatch = value.match(/([\d.]+)\s*px/i);
  if (pxMatch) return parseFloat(pxMatch[1]);

  const ptMatch = value.match(/([\d.]+)\s*pt/i);
  if (ptMatch) return parseFloat(ptMatch[1]) * (4 / 3);

  const remMatch = value.match(/([\d.]+)\s*rem/i);
  if (remMatch) return parseFloat(remMatch[1]) * 16;

  const emMatch = value.match(/([\d.]+)\s*em/i);
  if (emMatch) return parseFloat(emMatch[1]) * 16;

  const numMatch = value.match(/^([\d.]+)$/);
  if (numMatch) return parseFloat(numMatch[1]);

  return null;
}

function buildReport(
  issues: AccessibilityIssue[],
  contrastResults: ContrastCheckResult[],
  totalChecks: number,
  passed: number
): AccessibilityReport {
  const failed = issues.filter((i) => i.severity === 'error').length;
  const warnings = issues.filter((i) => i.severity === 'warning').length;
  const score = totalChecks > 0 ? Math.round((passed / totalChecks) * 100) : 100;

  let summary: string;
  if (score >= 90) summary = 'Excellent accessibility — minor improvements possible.';
  else if (score >= 70) summary = 'Good accessibility with some issues to address.';
  else if (score >= 50) summary = 'Moderate accessibility concerns — several fixes needed.';
  else summary = 'Significant accessibility issues detected — immediate attention required.';

  return { score, totalChecks, passed, failed, warnings, issues, contrastResults, summary };
}

export function auditSvgAccessibility(svgContent: string): AccessibilityReport {
  const issues: AccessibilityIssue[] = [];
  const contrastResults: ContrastCheckResult[] = [];
  let totalChecks = 0;
  let passed = 0;

  // Check for viewBox
  totalChecks++;
  if (!/viewBox\s*=/.test(svgContent)) {
    issues.push({
      severity: 'error',
      rule: 'svg-viewbox',
      message: 'SVG is missing a viewBox attribute',
      element: '<svg>',
      suggestion: 'Add a viewBox attribute (e.g. viewBox="0 0 200 200") for proper scaling.',
    });
  } else {
    passed++;
  }

  // Check for <title> element
  totalChecks++;
  if (!/<title[^>]*>/.test(svgContent)) {
    issues.push({
      severity: 'warning',
      rule: 'svg-title',
      message: 'SVG is missing a <title> element for accessibility',
      element: '<svg>',
      suggestion: 'Add a <title> element as the first child of <svg> to describe the graphic.',
    });
  } else {
    passed++;
  }

  // Check for role="img"
  totalChecks++;
  if (!/role\s*=\s*["']img["']/.test(svgContent)) {
    issues.push({
      severity: 'warning',
      rule: 'svg-role',
      message: 'SVG is missing role="img" attribute',
      element: '<svg>',
      suggestion: 'Add role="img" to the <svg> element for assistive technology.',
    });
  } else {
    passed++;
  }

  // Check text font sizes
  const textPattern = /<text[^>]*>([\s\S]*?)<\/text>/gi;
  let textMatch: RegExpExecArray | null;
  while ((textMatch = textPattern.exec(svgContent)) !== null) {
    totalChecks++;
    const tag = textMatch[0];
    const fontSizeMatch = tag.match(/font-size\s*[:=]\s*["']?([^;"']+)/i);
    if (fontSizeMatch) {
      const px = parseFontSize(fontSizeMatch[1]);
      if (px !== null && px < 12) {
        issues.push({
          severity: 'warning',
          rule: 'text-min-size',
          message: `Text element has font-size ${fontSizeMatch[1]} (< 12px minimum)`,
          element: '<text>',
          suggestion: 'Increase font-size to at least 12px for legibility.',
        });
      } else {
        passed++;
      }
    } else {
      passed++;
    }
  }

  // Extract colors and check contrast pairs
  const colors = extractColors(svgContent);
  if (colors.length >= 2) {
    for (let i = 0; i < colors.length; i++) {
      for (let j = i + 1; j < colors.length; j++) {
        const result = checkContrast(colors[i], colors[j]);
        contrastResults.push(result);
        totalChecks++;
        if (result.wcagAA) {
          passed++;
        } else if (!result.largeTextAA) {
          issues.push({
            severity: 'error',
            rule: 'color-contrast',
            message: `Insufficient contrast ratio ${result.ratio}:1 between ${colors[i]} and ${colors[j]}`,
            suggestion: `Adjust colors to achieve at least 4.5:1 contrast ratio for WCAG AA compliance.`,
          });
        } else {
          issues.push({
            severity: 'warning',
            rule: 'color-contrast',
            message: `Contrast ratio ${result.ratio}:1 between ${colors[i]} and ${colors[j]} only meets large text AA`,
            suggestion: `Consider increasing contrast to 4.5:1 for normal-sized text.`,
          });
        }
      }
    }
  }

  return buildReport(issues, contrastResults, totalChecks, passed);
}

export function auditBrandKitAccessibility(brandKit: any): AccessibilityReport {
  const issues: AccessibilityIssue[] = [];
  const contrastResults: ContrastCheckResult[] = [];
  let totalChecks = 0;
  let passed = 0;

  const paletteColors: Array<{ name: string; hex: string }> = [];

  if (brandKit?.palette) {
    const p = brandKit.palette;
    if (p.primary?.hex) paletteColors.push({ name: 'primary', hex: p.primary.hex });
    if (p.secondary?.hex) paletteColors.push({ name: 'secondary', hex: p.secondary.hex });
    if (p.accent?.hex) paletteColors.push({ name: 'accent', hex: p.accent.hex });
  }

  // Check each palette color against white and black
  for (const color of paletteColors) {
    const whiteResult = checkContrast(color.hex, '#ffffff');
    totalChecks++;
    contrastResults.push(whiteResult);
    if (whiteResult.wcagAA) {
      passed++;
    } else {
      issues.push({
        severity: 'warning',
        rule: 'brand-contrast-white',
        message: `${color.name} (${color.hex}) on white has contrast ratio ${whiteResult.ratio}:1 (below AA 4.5:1)`,
        suggestion: `Darken ${color.name} for use as text on white backgrounds.`,
      });
    }

    const blackResult = checkContrast(color.hex, '#000000');
    totalChecks++;
    contrastResults.push(blackResult);
    if (blackResult.wcagAA) {
      passed++;
    } else {
      issues.push({
        severity: 'warning',
        rule: 'brand-contrast-black',
        message: `${color.name} (${color.hex}) on black has contrast ratio ${blackResult.ratio}:1 (below AA 4.5:1)`,
        suggestion: `Lighten ${color.name} for use as text on dark backgrounds.`,
      });
    }
  }

  // Check primary vs secondary contrast
  if (paletteColors.length >= 2) {
    const primarySecondary = checkContrast(paletteColors[0].hex, paletteColors[1].hex);
    totalChecks++;
    contrastResults.push(primarySecondary);
    if (primarySecondary.wcagAA) {
      passed++;
    } else if (primarySecondary.largeTextAA) {
      passed++;
      issues.push({
        severity: 'info',
        rule: 'brand-primary-secondary',
        message: `Primary/secondary contrast ${primarySecondary.ratio}:1 meets large text AA but not normal text AA`,
        suggestion: 'Avoid using primary text on secondary background for small text.',
      });
    } else {
      issues.push({
        severity: 'warning',
        rule: 'brand-primary-secondary',
        message: `Primary/secondary contrast ${primarySecondary.ratio}:1 is below 3:1`,
        suggestion: 'Increase contrast between primary and secondary colors.',
      });
    }
  }

  // Check typography scale
  if (brandKit?.typography?.scale) {
    const scale = brandKit.typography.scale;
    for (const [name, value] of Object.entries(scale)) {
      if (typeof value !== 'string') continue;
      totalChecks++;
      const px = parseFontSize(value);
      if (px !== null && px < 12) {
        issues.push({
          severity: 'warning',
          rule: 'typography-min-size',
          message: `Typography scale "${name}" is ${value} (${px}px), below 12px minimum`,
          suggestion: `Consider increasing "${name}" to at least 12px (0.75rem) for readability.`,
        });
      } else {
        passed++;
      }
    }
  }

  return buildReport(issues, contrastResults, totalChecks, passed);
}

export function suggestFixes(issues: AccessibilityIssue[]): string[] {
  return issues.map((issue) => {
    const prefix = issue.severity === 'error' ? '[MUST FIX]' : issue.severity === 'warning' ? '[SHOULD FIX]' : '[CONSIDER]';
    const suggestion = issue.suggestion ?? 'Review and address this accessibility concern.';
    return `${prefix} ${issue.rule}: ${suggestion}`;
  });
}
