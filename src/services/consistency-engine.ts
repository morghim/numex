import * as fs from 'fs/promises';
import * as path from 'path';
import { logger } from '../utils/logger.js';

export interface ConsistencyIssue {
  severity: 'error' | 'warning' | 'info';
  designId: string;
  field: string;
  message: string;
  suggestion?: string;
}

export interface ConsistencyReport {
  totalDesigns: number;
  issues: ConsistencyIssue[];
  score: number;
  colorConsistency: boolean;
  summary: string;
}

interface DesignMeta {
  id: string;
  type: string;
  params?: Record<string, unknown>;
}

async function readDesigns(workspacePath: string): Promise<DesignMeta[]> {
  const designsDir = path.join(workspacePath, '.numex', 'designs');
  let entries: string[];
  try {
    entries = await fs.readdir(designsDir);
  } catch {
    return [];
  }

  const designs: DesignMeta[] = [];
  for (const entry of entries) {
    const metaPath = path.join(designsDir, entry, 'metadata.json');
    try {
      const raw = await fs.readFile(metaPath, 'utf-8');
      designs.push(JSON.parse(raw) as DesignMeta);
    } catch {
      // skip unreadable entries
    }
  }
  return designs;
}

async function readBrandKit(
  workspacePath: string,
  designId: string,
): Promise<Record<string, unknown> | null> {
  const kitPath = path.join(
    workspacePath,
    '.numex',
    'designs',
    designId,
    'brand-kit.json',
  );
  try {
    const raw = await fs.readFile(kitPath, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function extractColors(
  design: DesignMeta,
): { primary?: string; secondary?: string } {
  const params = design.params ?? {};
  return {
    primary: params.primary_color as string | undefined,
    secondary: params.secondary_color as string | undefined,
  };
}

export async function checkConsistency(
  workspacePath: string,
): Promise<ConsistencyReport> {
  const designs = await readDesigns(workspacePath);
  const issues: ConsistencyIssue[] = [];

  if (designs.length === 0) {
    return {
      totalDesigns: 0,
      issues: [],
      score: 100,
      colorConsistency: true,
      summary: 'No designs found.',
    };
  }

  const logoDesigns = designs.filter((d) => d.type === 'logo');
  const brandingDesigns = designs.filter((d) => d.type === 'branding');

  // Collect primary colors across logo designs
  const logoPrimaries = new Map<string, string[]>();
  for (const d of logoDesigns) {
    const { primary } = extractColors(d);
    if (primary) {
      const norm = primary.toLowerCase();
      const ids = logoPrimaries.get(norm) ?? [];
      ids.push(d.id);
      logoPrimaries.set(norm, ids);
    }
  }

  if (logoPrimaries.size > 1) {
    const colorList = Array.from(logoPrimaries.keys()).join(', ');
    issues.push({
      severity: 'warning',
      designId: logoDesigns[0].id,
      field: 'params.primary_color',
      message: `Multiple primary colors across logo designs: ${colorList}`,
      suggestion:
        'Consider unifying primary colors across all logo designs for brand consistency.',
    });
  }

  // Check brand kit consistency
  for (const bd of brandingDesigns) {
    const kit = await readBrandKit(workspacePath, bd.id);
    if (!kit) continue;

    const palette = kit.palette as
      | { primary?: { hex?: string }; secondary?: { hex?: string } }
      | undefined;
    if (!palette) continue;

    const brandPrimary = palette.primary?.hex?.toLowerCase();
    const brandSecondary = palette.secondary?.hex?.toLowerCase();

    for (const ld of logoDesigns) {
      const { primary, secondary } = extractColors(ld);
      if (brandPrimary && primary && primary.toLowerCase() !== brandPrimary) {
        issues.push({
          severity: 'warning',
          designId: ld.id,
          field: 'params.primary_color',
          message: `Logo primary color (${primary}) differs from brand kit primary (${brandPrimary})`,
          suggestion: `Update logo to use brand primary color ${brandPrimary}.`,
        });
      }
      if (
        brandSecondary &&
        secondary &&
        secondary.toLowerCase() !== brandSecondary
      ) {
        issues.push({
          severity: 'info',
          designId: ld.id,
          field: 'params.secondary_color',
          message: `Logo secondary color (${secondary}) differs from brand kit secondary (${brandSecondary})`,
        });
      }
    }
  }

  // Check naming consistency
  const projectNames = new Set<string>();
  for (const d of designs) {
    const name =
      (d.params?.text as string) ?? (d.params?.projectName as string);
    if (name) projectNames.add(name);
  }
  if (projectNames.size > 1) {
    issues.push({
      severity: 'warning',
      designId: designs[0].id,
      field: 'params.text',
      message: `Inconsistent project names across designs: ${Array.from(projectNames).join(', ')}`,
      suggestion: 'Use the same project name in all designs.',
    });
  }

  // Calculate score
  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const infoCount = issues.filter((i) => i.severity === 'info').length;
  const deductions = errorCount * 20 + warningCount * 10 + infoCount * 2;
  const score = Math.max(0, Math.min(100, 100 - deductions));
  const colorConsistency = logoPrimaries.size <= 1;

  const summary =
    issues.length === 0
      ? `All ${designs.length} designs are consistent.`
      : `Found ${issues.length} issue(s) across ${designs.length} designs. Score: ${score}/100.`;

  logger.info('Consistency check complete', {
    totalDesigns: designs.length,
    issues: issues.length,
    score,
  });

  return {
    totalDesigns: designs.length,
    issues,
    score,
    colorConsistency,
    summary,
  };
}

export async function getDesignPalette(
  workspacePath: string,
): Promise<{ colors: string[]; sources: Record<string, string[]> }> {
  const designs = await readDesigns(workspacePath);
  const sources: Record<string, string[]> = {};

  for (const d of designs) {
    const { primary, secondary } = extractColors(d);
    for (const color of [primary, secondary]) {
      if (!color) continue;
      const norm = color.toLowerCase();
      if (!sources[norm]) sources[norm] = [];
      if (!sources[norm].includes(d.id)) sources[norm].push(d.id);
    }

    // Also try brand-kit.json for branding designs
    if (d.type === 'branding') {
      const kit = await readBrandKit(workspacePath, d.id);
      if (kit) {
        const palette = kit.palette as Record<string, unknown> | undefined;
        if (palette) {
          const extractHex = (val: unknown): string | undefined => {
            if (typeof val === 'string') return val.toLowerCase();
            if (val && typeof val === 'object' && 'hex' in (val as Record<string, unknown>))
              return ((val as Record<string, string>).hex ?? '').toLowerCase();
            return undefined;
          };

          for (const [, v] of Object.entries(palette)) {
            const hex = extractHex(v);
            if (hex && hex.startsWith('#')) {
              if (!sources[hex]) sources[hex] = [];
              if (!sources[hex].includes(d.id)) sources[hex].push(d.id);
            }
            if (v && typeof v === 'object' && !('hex' in (v as Record<string, unknown>))) {
              for (const [, sv] of Object.entries(v as Record<string, unknown>)) {
                const shex = extractHex(sv);
                if (shex && shex.startsWith('#')) {
                  if (!sources[shex]) sources[shex] = [];
                  if (!sources[shex].includes(d.id)) sources[shex].push(d.id);
                }
              }
            }
          }
        }
      }
    }
  }

  return { colors: Object.keys(sources), sources };
}
