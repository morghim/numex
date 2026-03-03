/**
 * Headless logo SVG generation for Designer MCP.
 * Deterministic output from params; v1 uses pure SVG (no ImageGenerationService).
 */

export interface LogoParams {
  text?: string;
  shape?: 'circle' | 'square' | 'rounded';
  primary_color?: string;
  secondary_color?: string;
  width?: number;
  height?: number;
}

const DEFAULTS: Required<LogoParams> = {
  text: 'Logo',
  shape: 'circle',
  primary_color: '#2563eb',
  secondary_color: '#ffffff',
  width: 200,
  height: 200,
};

function applyDefaults(params: LogoParams): Required<LogoParams> {
  return {
    text: params.text ?? DEFAULTS.text,
    shape: params.shape ?? DEFAULTS.shape,
    primary_color: params.primary_color ?? DEFAULTS.primary_color,
    secondary_color: params.secondary_color ?? DEFAULTS.secondary_color,
    width: params.width ?? DEFAULTS.width,
    height: params.height ?? DEFAULTS.height,
  };
}

/**
 * Generate a deterministic SVG string for a logo.
 * Used by design_create(type=logo) and design_update when logo params are provided.
 */
export function generateLogoSvg(params: LogoParams): string {
  const p = applyDefaults(params);
  const w = Math.max(32, p.width);
  const h = Math.max(32, p.height);
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(w, h) / 2 - 8;

  let shapeEl: string;
  if (p.shape === 'circle') {
    shapeEl = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${escapeXml(p.primary_color)}" />`;
  } else if (p.shape === 'rounded') {
    const pad = 8;
    const rx = Math.min(16, (w - pad * 2) / 4);
    shapeEl = `<rect x="${pad}" y="${pad}" width="${w - pad * 2}" height="${h - pad * 2}" rx="${rx}" ry="${rx}" fill="${escapeXml(p.primary_color)}" />`;
  } else {
    const pad = 8;
    shapeEl = `<rect x="${pad}" y="${pad}" width="${w - pad * 2}" height="${h - pad * 2}" fill="${escapeXml(p.primary_color)}" />`;
  }

  const textEl = p.text
    ? `<text x="${cx}" y="${cy}" dominant-baseline="middle" text-anchor="middle" fill="${escapeXml(p.secondary_color)}" font-family="system-ui, sans-serif" font-size="${Math.min(24, r / 2)}">${escapeXml(p.text)}</text>`
    : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  ${shapeEl}
  ${textEl}
</svg>`;
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
