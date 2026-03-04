/**
 * Brand Validation Service: validates designs against professional visual identity
 * standards (WCAG 2.1, Apple HIG, Material Design 3, W3C SVG).
 * Runs post-generation to produce a compliance score and actionable issues.
 */

import chroma from 'chroma-js';

export interface ValidationIssue {
  severity: 'error' | 'warning' | 'info';
  standard: string;
  rule: string;
  message: string;
  suggestion?: string;
}

export interface ValidationReport {
  score: number;
  totalChecks: number;
  passed: number;
  failed: number;
  warnings: number;
  issues: ValidationIssue[];
  standards: string[];
  summary: string;
}

const GOLDEN_RATIO = 1.618;

function contrastRatio(c1: string, c2: string): number {
  try { return chroma.contrast(c1, c2); } catch { return 0; }
}

function extractHexColors(content: string): string[] {
  const colors = new Set<string>();
  const pattern = /#(?:[0-9a-fA-F]{3}){1,2}\b/g;
  let m: RegExpExecArray | null;
  while ((m = pattern.exec(content)) !== null) {
    let hex = m[0].toLowerCase();
    if (hex.length === 4) hex = `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`;
    colors.add(hex);
  }
  return Array.from(colors);
}

function extractViewBox(svg: string): { x: number; y: number; w: number; h: number } | null {
  const m = svg.match(/viewBox=["']([^"']+)["']/);
  if (!m) return null;
  const parts = m[1].trim().split(/[\s,]+/).map(Number);
  if (parts.length !== 4 || parts.some(isNaN)) return null;
  return { x: parts[0], y: parts[1], w: parts[2], h: parts[3] };
}

function extractWidthHeight(svg: string): { w: number; h: number } | null {
  const wm = svg.match(/\bwidth=["'](\d+)/);
  const hm = svg.match(/\bheight=["'](\d+)/);
  if (wm && hm) return { w: parseInt(wm[1]), h: parseInt(hm[1]) };
  return null;
}

function extractFontSizes(svg: string): number[] {
  const sizes: number[] = [];
  const pattern = /font-size=["']?([\d.]+)/g;
  let m: RegExpExecArray | null;
  while ((m = pattern.exec(svg)) !== null) sizes.push(parseFloat(m[1]));
  return sizes;
}

/**
 * Validate an SVG logo against professional visual identity standards.
 */
export function validateLogo(svgContent: string, brandPalette?: string[]): ValidationReport {
  const issues: ValidationIssue[] = [];
  const standards = new Set<string>();
  let totalChecks = 0;
  let passed = 0;

  const colors = extractHexColors(svgContent);
  const vb = extractViewBox(svgContent);
  const dims = extractWidthHeight(svgContent);
  const fontSizes = extractFontSizes(svgContent);

  // === WCAG 2.1 ===
  standards.add('WCAG 2.1');

  // Contrast: check all color pairs for foreground/background contrast
  totalChecks++;
  if (colors.length >= 2) {
    let hasGoodContrast = false;
    for (let i = 0; i < colors.length; i++) {
      for (let j = i + 1; j < colors.length; j++) {
        const ratio = contrastRatio(colors[i], colors[j]);
        if (ratio >= 4.5) hasGoodContrast = true;
      }
    }
    if (hasGoodContrast) {
      passed++;
    } else {
      issues.push({
        severity: 'error', standard: 'WCAG 2.1', rule: 'contrast-minimum',
        message: 'No color pair meets WCAG AA contrast ratio (4.5:1)',
        suggestion: 'Increase contrast between text and background colors',
      });
    }
  } else {
    passed++;
  }

  // Minimum font size
  totalChecks++;
  const tooSmall = fontSizes.filter((s) => s < 10);
  if (tooSmall.length === 0) {
    passed++;
  } else {
    issues.push({
      severity: 'warning', standard: 'WCAG 2.1', rule: 'text-size',
      message: `Font size ${tooSmall[0]}px is below minimum readable size (10px)`,
      suggestion: 'Use at least 10px for any visible text in logos',
    });
  }

  // Title element for accessibility
  totalChecks++;
  if (/<title[^>]*>/.test(svgContent)) {
    passed++;
  } else {
    issues.push({
      severity: 'warning', standard: 'W3C SVG', rule: 'title-element',
      message: 'SVG missing <title> element for screen readers',
      suggestion: 'Add <title>Brand Name logo</title> inside the <svg> element',
    });
  }

  // === W3C SVG 1.1 / SVG 2 ===
  standards.add('W3C SVG');

  // viewBox
  totalChecks++;
  if (vb) {
    passed++;
  } else {
    issues.push({
      severity: 'error', standard: 'W3C SVG', rule: 'viewBox',
      message: 'SVG missing viewBox attribute — required for responsive scaling',
      suggestion: 'Add viewBox="0 0 width height" to the <svg> element',
    });
  }

  // xmlns
  totalChecks++;
  if (svgContent.includes('xmlns=')) {
    passed++;
  } else {
    issues.push({
      severity: 'error', standard: 'W3C SVG', rule: 'xmlns',
      message: 'SVG missing xmlns attribute',
      suggestion: 'Add xmlns="http://www.w3.org/2000/svg" to the <svg> element',
    });
  }

  // No external resources
  totalChecks++;
  if (!/@import|xlink:href=["']https?:|href=["']https?:/.test(svgContent)) {
    passed++;
  } else {
    issues.push({
      severity: 'error', standard: 'W3C SVG', rule: 'self-contained',
      message: 'SVG references external resources — logo must be self-contained',
      suggestion: 'Remove @import, external xlink:href, and external href references',
    });
  }

  // No script tags
  totalChecks++;
  if (!/<script/i.test(svgContent)) {
    passed++;
  } else {
    issues.push({
      severity: 'error', standard: 'W3C SVG', rule: 'no-scripts',
      message: 'SVG contains <script> tags — not allowed in logos',
    });
  }

  // === Clear Space (Brand Standard) ===
  standards.add('Brand Guidelines');

  totalChecks++;
  if (vb && dims) {
    const minPad = Math.min(dims.w, dims.h) * 0.05;
    const hasTitle = /<title/.test(svgContent);
    // Check if there's reasonable padding (shape isn't flush to edge)
    const shapePatterns = svgContent.match(/\b(?:cx|x|x1)=["'](\d+)/g) || [];
    const minCoord = shapePatterns.reduce((min, s) => {
      const val = parseInt(s.replace(/\D+/g, ''));
      return val > 0 && val < min ? val : min;
    }, Infinity);
    if (minCoord >= minPad || minCoord === Infinity) {
      passed++;
    } else {
      issues.push({
        severity: 'warning', standard: 'Brand Guidelines', rule: 'clear-space',
        message: `Logo clear space (${minCoord}px) is below recommended minimum (${Math.round(minPad)}px)`,
        suggestion: `Maintain at least ${Math.round(minPad)}px clear space around the logo mark`,
      });
    }
  } else {
    passed++;
  }

  // === Scalability (Apple HIG / Material Design) ===
  standards.add('Apple HIG');
  standards.add('Material Design 3');

  // Check logo works at favicon size (16x16)
  totalChecks++;
  if (fontSizes.length === 0 || fontSizes.every((s) => s <= 24)) {
    passed++;
  } else {
    issues.push({
      severity: 'info', standard: 'Apple HIG', rule: 'scalability',
      message: 'Large font sizes may become unreadable when scaled to favicon (16x16)',
      suggestion: 'Test logo at 16x16 and 32x32 sizes for legibility',
    });
  }

  // === Color Palette Compliance ===
  if (brandPalette && brandPalette.length > 0) {
    standards.add('Brand Palette');

    totalChecks++;
    const normalizedPalette = new Set(brandPalette.map((c) => c.toLowerCase()));
    const offPaletteColors = colors.filter(
      (c) => !normalizedPalette.has(c) && c !== '#000000' && c !== '#ffffff'
    );
    if (offPaletteColors.length === 0) {
      passed++;
    } else {
      issues.push({
        severity: 'warning', standard: 'Brand Palette', rule: 'palette-compliance',
        message: `Colors used outside brand palette: ${offPaletteColors.join(', ')}`,
        suggestion: 'Use only colors from the defined brand palette for consistency',
      });
    }
  }

  // === Color Count (Professional Standard) ===
  totalChecks++;
  const uniqueNonBW = colors.filter((c) => c !== '#000000' && c !== '#ffffff');
  if (uniqueNonBW.length <= 5) {
    passed++;
  } else {
    issues.push({
      severity: 'warning', standard: 'Brand Guidelines', rule: 'color-limit',
      message: `Logo uses ${uniqueNonBW.length} colors — professional logos typically use 2-4`,
      suggestion: 'Reduce the number of unique colors for a cleaner, more professional look',
    });
  }

  // === Typography Limit ===
  totalChecks++;
  const fontFamilies = new Set<string>();
  const ffPattern = /font-family=["']([^"']+)/g;
  let ffm: RegExpExecArray | null;
  while ((ffm = ffPattern.exec(svgContent)) !== null) {
    fontFamilies.add(ffm[1].split(',')[0].trim().toLowerCase());
  }
  if (fontFamilies.size <= 2) {
    passed++;
  } else {
    issues.push({
      severity: 'warning', standard: 'Brand Guidelines', rule: 'font-limit',
      message: `Logo uses ${fontFamilies.size} font families — maximum recommended is 2`,
      suggestion: 'Limit to 1-2 font families for visual cohesion',
    });
  }

  // === Aspect Ratio (Square preferred for icons) ===
  totalChecks++;
  if (dims && dims.w === dims.h) {
    passed++;
  } else if (dims) {
    const ratio = dims.w / dims.h;
    if (ratio >= 0.8 && ratio <= 1.2) {
      passed++;
      issues.push({
        severity: 'info', standard: 'Material Design 3', rule: 'aspect-ratio',
        message: `Logo is ${dims.w}x${dims.h} — near-square but not exactly 1:1`,
        suggestion: 'Consider a square canvas for maximum platform compatibility',
      });
    } else {
      issues.push({
        severity: 'warning', standard: 'Material Design 3', rule: 'aspect-ratio',
        message: `Logo aspect ratio ${ratio.toFixed(2)}:1 — square (1:1) is recommended for icons`,
        suggestion: 'Create a square version for app icons and favicons',
      });
    }
  } else {
    passed++;
  }

  // === File Size ===
  totalChecks++;
  const sizeKB = Buffer.byteLength(svgContent, 'utf-8') / 1024;
  if (sizeKB <= 50) {
    passed++;
  } else {
    issues.push({
      severity: 'warning', standard: 'Web Performance', rule: 'file-size',
      message: `SVG is ${sizeKB.toFixed(1)}KB — keep under 50KB for web performance`,
      suggestion: 'Simplify paths or remove unnecessary elements to reduce file size',
    });
  }

  const failed = issues.filter((i) => i.severity === 'error').length;
  const warnings = issues.filter((i) => i.severity === 'warning').length;
  const score = totalChecks > 0 ? Math.round((passed / totalChecks) * 100) : 100;

  let summary: string;
  if (score >= 95) summary = 'Excellent — meets all major visual identity standards.';
  else if (score >= 80) summary = 'Good — meets most standards with minor improvements needed.';
  else if (score >= 60) summary = 'Fair — several standards not met, review recommended.';
  else summary = 'Poor — significant compliance issues require attention.';

  return { score, totalChecks, passed, failed, warnings, issues, standards: Array.from(standards), summary };
}


/**
 * Validate a brand kit JSON against professional standards.
 */
export function validateBrandKit(brandKit: any): ValidationReport {
  const issues: ValidationIssue[] = [];
  const standards = new Set<string>(['Brand Guidelines', 'WCAG 2.1', 'Material Design 3']);
  let totalChecks = 0;
  let passed = 0;

  // Palette exists
  totalChecks++;
  if (brandKit?.palette) { passed++; } else {
    issues.push({ severity: 'error', standard: 'Brand Guidelines', rule: 'palette-exists', message: 'Brand kit missing color palette' });
  }

  // Primary color exists and is valid
  totalChecks++;
  const primary = brandKit?.palette?.primary?.hex || brandKit?.palette?.primary;
  if (primary && /^#[0-9a-fA-F]{6}$/.test(primary)) { passed++; } else {
    issues.push({ severity: 'error', standard: 'Brand Guidelines', rule: 'primary-color', message: 'Missing or invalid primary color' });
  }

  // Neutral scale has sufficient steps
  totalChecks++;
  const neutrals = brandKit?.palette?.neutral;
  if (neutrals && Object.keys(neutrals).length >= 5) { passed++; } else {
    issues.push({ severity: 'warning', standard: 'Material Design 3', rule: 'neutral-scale', message: 'Neutral scale should have at least 5 steps (50-900)', suggestion: 'Add neutral shades: 50, 100, 200, ..., 900' });
  }

  // Semantic colors
  totalChecks++;
  const hasSemantics = brandKit?.palette?.success && brandKit?.palette?.warning && brandKit?.palette?.error;
  if (hasSemantics) { passed++; } else {
    issues.push({ severity: 'warning', standard: 'Material Design 3', rule: 'semantic-colors', message: 'Missing semantic colors (success, warning, error)', suggestion: 'Add success (#22c55e), warning (#eab308), error (#ef4444)' });
  }

  // Typography
  totalChecks++;
  if (brandKit?.typography?.heading && brandKit?.typography?.body) { passed++; } else {
    issues.push({ severity: 'error', standard: 'Brand Guidelines', rule: 'typography', message: 'Brand kit must define heading and body typography' });
  }

  // Typography scale
  totalChecks++;
  const scale = brandKit?.typography?.scale;
  if (scale && Object.keys(scale).length >= 4) { passed++; } else {
    issues.push({ severity: 'warning', standard: 'Material Design 3', rule: 'type-scale', message: 'Typography scale should have at least 4 sizes', suggestion: 'Define: xs, sm, base, lg, xl, 2xl at minimum' });
  }

  // Spacing system
  totalChecks++;
  if (brandKit?.spacing) { passed++; } else {
    issues.push({ severity: 'warning', standard: 'Material Design 3', rule: 'spacing', message: 'Missing spacing system' });
  }

  // Border radius
  totalChecks++;
  if (brandKit?.borderRadius) { passed++; } else {
    issues.push({ severity: 'info', standard: 'Brand Guidelines', rule: 'border-radius', message: 'No border radius tokens defined' });
  }

  // Logo usage guidelines
  totalChecks++;
  if (brandKit?.logoUsage) { passed++; } else {
    issues.push({ severity: 'warning', standard: 'Brand Guidelines', rule: 'logo-usage', message: 'Missing logo usage guidelines (min size, clear space, don\'ts)' });
  }

  // Primary vs white contrast
  totalChecks++;
  if (primary) {
    const whiteContrast = contrastRatio(primary, '#ffffff');
    const blackContrast = contrastRatio(primary, '#000000');
    if (whiteContrast >= 3 || blackContrast >= 3) { passed++; } else {
      issues.push({ severity: 'error', standard: 'WCAG 2.1', rule: 'primary-contrast', message: `Primary color ${primary} doesn't have sufficient contrast with white or black`, suggestion: 'Choose a primary color with at least 3:1 contrast against white or black' });
    }
  } else {
    passed++;
  }

  const failed = issues.filter((i) => i.severity === 'error').length;
  const warnings = issues.filter((i) => i.severity === 'warning').length;
  const score = totalChecks > 0 ? Math.round((passed / totalChecks) * 100) : 100;

  let summary: string;
  if (score >= 95) summary = 'Brand kit meets all professional standards.';
  else if (score >= 80) summary = 'Good brand kit with minor improvements needed.';
  else if (score >= 60) summary = 'Brand kit needs work to meet industry standards.';
  else summary = 'Brand kit has significant gaps — review required.';

  return { score, totalChecks, passed, failed, warnings, issues, standards: Array.from(standards), summary };
}

const STRUCTURAL_RULES = new Set(['aspect-ratio', 'scalability']);

/**
 * Separate issues into AI-fixable and structural (need regeneration).
 */
export function categorizeIssues(issues: ValidationIssue[]): {
  fixable: ValidationIssue[];
  structural: ValidationIssue[];
} {
  const fixable: ValidationIssue[] = [];
  const structural: ValidationIssue[] = [];
  for (const issue of issues) {
    if (!issue.suggestion) continue;
    if (STRUCTURAL_RULES.has(issue.rule)) {
      structural.push(issue);
    } else {
      fixable.push(issue);
    }
  }
  return { fixable, structural };
}

/**
 * Build enriched feedback for AI refinement from validation issues.
 * Includes concrete color values, target ratios, and palette hex lists
 * so the AI has actionable data instead of generic advice.
 */
export function buildEnrichedFeedback(
  issues: ValidationIssue[],
  svgContent: string,
  brandPalette?: string[]
): string {
  const parts: string[] = [];

  for (const issue of issues) {
    if (!issue.suggestion) continue;

    if (issue.rule === 'contrast-minimum') {
      const colors = extractHexColors(svgContent);
      const pairDetails = colors
        .flatMap((a, i) => colors.slice(i + 1).map((b) => {
          const r = contrastRatio(a, b);
          return { a, b, r };
        }))
        .filter((p) => p.r < 4.5 && p.r > 0)
        .slice(0, 3)
        .map((p) => `${p.a}/${p.b} is ${p.r.toFixed(1)}:1`);

      parts.push(
        `WCAG AA requires contrast ratio >= 4.5:1. ` +
        `Failing pairs: ${pairDetails.join('; ')}. ` +
        `Either darken the background or lighten the foreground text to reach 4.5:1.`
      );
    } else if (issue.rule === 'palette-compliance' && brandPalette?.length) {
      const colors = extractHexColors(svgContent);
      const normalizedPalette = new Set(brandPalette.map((c) => c.toLowerCase()));
      const offColors = colors.filter(
        (c) => !normalizedPalette.has(c) && c !== '#000000' && c !== '#ffffff'
      );
      parts.push(
        `Replace off-palette colors (${offColors.join(', ')}) with colors from the brand palette: ${brandPalette.join(', ')}. ` +
        `Do NOT introduce any new colors outside this palette.`
      );
    } else if (issue.rule === 'color-limit') {
      parts.push(
        `Reduce unique colors to 4 or fewer (excluding black/white). ` +
        `Merge similar shades into a single color.`
      );
    } else if (issue.rule === 'text-size') {
      parts.push(`Set all font-size attributes to at least 10px.`);
    } else if (issue.rule === 'title-element') {
      parts.push(`Add <title>Logo</title> as the first child inside the <svg> element.`);
    } else if (issue.rule === 'viewBox') {
      parts.push(`Add viewBox="0 0 200 200" to the <svg> element.`);
    } else if (issue.rule === 'xmlns') {
      parts.push(`Add xmlns="http://www.w3.org/2000/svg" to the <svg> element.`);
    } else if (issue.rule === 'clear-space') {
      parts.push(issue.suggestion);
    } else {
      parts.push(issue.suggestion);
    }
  }

  return parts.join('. ');
}
