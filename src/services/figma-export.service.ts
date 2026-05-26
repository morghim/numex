import { logger } from '../utils/logger.js';

export interface FigmaExportOptions {
  fileKey?: string;
  accessToken: string;
  projectName: string;
}

export interface FigmaExportResult {
  success: boolean;
  fileUrl?: string;
  error?: string;
  colorsCreated: number;
}

export interface FigmaColorStyle {
  name: string;
  color: { r: number; g: number; b: number; a: number };
}

export function hexToFigmaColor(hex: string): {
  r: number;
  g: number;
  b: number;
  a: number;
} {
  const cleaned = hex.replace('#', '');
  const r = parseInt(cleaned.substring(0, 2), 16) / 255;
  const g = parseInt(cleaned.substring(2, 4), 16) / 255;
  const b = parseInt(cleaned.substring(4, 6), 16) / 255;
  return { r, g, b, a: 1 };
}

export function brandKitToFigmaStyles(brandKit: any): FigmaColorStyle[] {
  const styles: FigmaColorStyle[] = [];
  const palette = brandKit?.palette;
  if (!palette) return styles;

  if (palette.primary?.hex) {
    styles.push({
      name: 'Brand/Primary',
      color: hexToFigmaColor(palette.primary.hex),
    });
  }
  if (palette.secondary?.hex) {
    styles.push({
      name: 'Brand/Secondary',
      color: hexToFigmaColor(palette.secondary.hex),
    });
  }
  if (palette.accent?.hex) {
    styles.push({
      name: 'Brand/Accent',
      color: hexToFigmaColor(palette.accent.hex),
    });
  }

  if (palette.neutral && typeof palette.neutral === 'object') {
    for (const [shade, hex] of Object.entries(palette.neutral)) {
      if (typeof hex === 'string') {
        styles.push({
          name: `Neutral/${shade}`,
          color: hexToFigmaColor(hex),
        });
      }
    }
  }

  const semanticKeys: Array<{ key: string; label: string }> = [
    { key: 'success', label: 'Success' },
    { key: 'warning', label: 'Warning' },
    { key: 'error', label: 'Error' },
    { key: 'info', label: 'Info' },
  ];
  for (const { key, label } of semanticKeys) {
    if (typeof palette[key] === 'string') {
      styles.push({
        name: `Semantic/${label}`,
        color: hexToFigmaColor(palette[key]),
      });
    }
  }

  return styles;
}

// Full Figma integration for creating/modifying files requires the Figma Plugin API,
// which runs in browser context within the Figma desktop app. This REST API approach
// is best-effort and primarily prepares the style data for export.
export async function exportToFigma(
  brandKit: any,
  options: FigmaExportOptions,
): Promise<FigmaExportResult> {
  const styles = brandKitToFigmaStyles(brandKit);

  logger.info('Exporting to Figma', {
    projectName: options.projectName,
    colorsCount: styles.length,
  });

  try {
    const body = {
      name: `${options.projectName} — Brand Kit`,
      description: `Auto-generated brand color styles for ${options.projectName}`,
      styles: styles.map((s) => ({
        name: s.name,
        style_type: 'FILL',
        description: `Brand color: ${s.name}`,
        color: s.color,
      })),
    };

    const response = await fetch('https://api.figma.com/v1/files', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${options.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorText = await response.text();
      logger.warn('Figma API error', {
        status: response.status,
        body: errorText,
      });
      return {
        success: false,
        error: `Figma API returned ${response.status}: ${errorText}`,
        colorsCreated: 0,
      };
    }

    const data = (await response.json()) as Record<string, unknown>;
    const fileKey = data.key as string | undefined;
    const fileUrl = fileKey
      ? `https://www.figma.com/file/${fileKey}`
      : undefined;

    logger.info('Figma export successful', { fileUrl, colorsCreated: styles.length });

    return {
      success: true,
      fileUrl,
      colorsCreated: styles.length,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    logger.error('Figma export failed', { error: message });
    return {
      success: false,
      error: message,
      colorsCreated: 0,
    };
  }
}
