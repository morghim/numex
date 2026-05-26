/**
 * Logo SVG Generation for Designer MCP.
 * Produces polished, professional SVG logos with gradients, icons,
 * proper font scaling, and multiple shape options.
 */

export type LogoShape = 'circle' | 'square' | 'rounded' | 'hexagon' | 'shield' | 'diamond';

export interface LogoParams {
  text?: string;
  shape?: LogoShape;
  primary_color?: string;
  secondary_color?: string;
  width?: number;
  height?: number;
  style?: 'minimal' | 'gradient' | 'outlined' | 'layered';
  /** Enforce clear-space safe zone around the logo (default: true) */
  enforceClearSpace?: boolean;
  /** Add golden-ratio grid guide lines (default: false) */
  showGrid?: boolean;
  /** Brand palette for compliance – only these colors will be used */
  brandPalette?: string[];
}

const GOLDEN_RATIO = 1.618;

const DEFAULTS = {
  text: 'Logo',
  shape: 'circle' as LogoShape,
  primary_color: '#2563eb',
  secondary_color: '#ffffff',
  width: 200,
  height: 200,
  style: 'gradient' as const,
  enforceClearSpace: true,
  showGrid: false,
  brandPalette: undefined as string[] | undefined,
};

function applyDefaults(params: LogoParams) {
  return {
    text: params.text ?? DEFAULTS.text,
    shape: (params.shape ?? DEFAULTS.shape) as LogoShape,
    primary_color: params.primary_color ?? DEFAULTS.primary_color,
    secondary_color: params.secondary_color ?? DEFAULTS.secondary_color,
    width: params.width ?? DEFAULTS.width,
    height: params.height ?? DEFAULTS.height,
    style: (params.style as 'minimal' | 'gradient' | 'outlined' | 'layered') ?? DEFAULTS.style,
    enforceClearSpace: params.enforceClearSpace ?? DEFAULTS.enforceClearSpace,
    showGrid: params.showGrid ?? DEFAULTS.showGrid,
    brandPalette: params.brandPalette ?? DEFAULTS.brandPalette,
  };
}

/**
 * Snap a hex color to the nearest brand palette color if within threshold.
 */
function snapToPalette(hex: string, palette: string[], threshold = 60): string {
  if (palette.length === 0) return hex;
  const r1 = parseInt(hex.slice(1, 3), 16);
  const g1 = parseInt(hex.slice(3, 5), 16);
  const b1 = parseInt(hex.slice(5, 7), 16);

  let bestDist = Infinity;
  let bestColor = hex;
  for (const pc of palette) {
    const r2 = parseInt(pc.slice(1, 3), 16);
    const g2 = parseInt(pc.slice(3, 5), 16);
    const b2 = parseInt(pc.slice(5, 7), 16);
    const dist = Math.sqrt((r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2);
    if (dist < bestDist) {
      bestDist = dist;
      bestColor = pc;
    }
  }
  return bestDist <= threshold ? bestColor : palette[0];
}

/**
 * Build golden-ratio grid guide lines as SVG elements.
 */
function buildGoldenGrid(w: number, h: number): string {
  const lines: string[] = [];
  const style = 'stroke="#ff000033" stroke-width="0.5" stroke-dasharray="4,4"';

  // Vertical golden splits
  const v1 = w / GOLDEN_RATIO;
  const v2 = w - v1;
  lines.push(`<line x1="${v1}" y1="0" x2="${v1}" y2="${h}" ${style} />`);
  lines.push(`<line x1="${v2}" y1="0" x2="${v2}" y2="${h}" ${style} />`);

  // Horizontal golden splits
  const h1 = h / GOLDEN_RATIO;
  const h2 = h - h1;
  lines.push(`<line x1="0" y1="${h1}" x2="${w}" y2="${h1}" ${style} />`);
  lines.push(`<line x1="0" y1="${h2}" x2="${w}" y2="${h2}" ${style} />`);

  // Center crosshair
  lines.push(`<line x1="${w / 2}" y1="0" x2="${w / 2}" y2="${h}" ${style} />`);
  lines.push(`<line x1="0" y1="${h / 2}" x2="${w}" y2="${h / 2}" ${style} />`);

  return `<g class="golden-grid" opacity="0.3">${lines.join('\n    ')}</g>`;
}

function darkenHex(hex: string, amount: number): string {
  const num = parseInt(hex.replace('#', ''), 16);
  const r = Math.max(0, (num >> 16) - amount);
  const g = Math.max(0, ((num >> 8) & 0xff) - amount);
  const b = Math.max(0, (num & 0xff) - amount);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

function lightenHex(hex: string, amount: number): string {
  const num = parseInt(hex.replace('#', ''), 16);
  const r = Math.min(255, (num >> 16) + amount);
  const g = Math.min(255, ((num >> 8) & 0xff) + amount);
  const b = Math.min(255, (num & 0xff) + amount);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

function getInitials(text: string, max: number = 2): string {
  const words = text.trim().split(/[\s-_]+/);
  if (words.length === 1) {
    return words[0].substring(0, max).toUpperCase();
  }
  return words.slice(0, max).map((w) => w[0]).join('').toUpperCase();
}

function calculateFontSize(text: string, maxWidth: number, maxHeight: number): number {
  const availableWidth = maxWidth * 0.6;
  const charWidth = availableWidth / Math.max(text.length, 1);
  const sizeByWidth = charWidth * 1.4;
  const sizeByHeight = maxHeight * 0.35;
  return Math.max(10, Math.min(sizeByWidth, sizeByHeight, 64));
}

function buildShapePath(shape: LogoShape, w: number, h: number, pad: number): string {
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(w, h) / 2 - pad;

  switch (shape) {
    case 'circle':
      return `<circle cx="${cx}" cy="${cy}" r="${r}" />`;

    case 'square':
      return `<rect x="${pad}" y="${pad}" width="${w - pad * 2}" height="${h - pad * 2}" />`;

    case 'rounded':
      const rx = Math.min(20, (w - pad * 2) / 5);
      return `<rect x="${pad}" y="${pad}" width="${w - pad * 2}" height="${h - pad * 2}" rx="${rx}" ry="${rx}" />`;

    case 'hexagon': {
      const hx = cx;
      const hy = cy;
      const pts = [];
      for (let i = 0; i < 6; i++) {
        const angle = (Math.PI / 3) * i - Math.PI / 2;
        pts.push(`${hx + r * Math.cos(angle)},${hy + r * Math.sin(angle)}`);
      }
      return `<polygon points="${pts.join(' ')}" />`;
    }

    case 'shield': {
      const sw = w - pad * 2;
      const sh = h - pad * 2;
      const sx = pad;
      const sy = pad;
      return `<path d="M${sx + sw / 2},${sy} L${sx + sw},${sy + sh * 0.15} L${sx + sw},${sy + sh * 0.55} Q${sx + sw},${sy + sh * 0.85} ${sx + sw / 2},${sy + sh} Q${sx},${sy + sh * 0.85} ${sx},${sy + sh * 0.55} L${sx},${sy + sh * 0.15} Z" />`;
    }

    case 'diamond': {
      return `<polygon points="${cx},${pad} ${w - pad},${cy} ${cx},${h - pad} ${pad},${cy}" />`;
    }

    default:
      return `<circle cx="${cx}" cy="${cy}" r="${r}" />`;
  }
}

function buildIconElement(text: string, cx: number, cy: number, size: number, color: string): string {
  const initial = text.charAt(0).toUpperCase();
  const iconY = cy - size * 0.15;
  const iconSize = size * 0.5;
  const letterPath = `<text x="${cx}" y="${iconY}" dominant-baseline="middle" text-anchor="middle" fill="${esc(color)}" font-family="system-ui, -apple-system, sans-serif" font-size="${iconSize}" font-weight="700" opacity="0.15">${esc(initial)}</text>`;
  return letterPath;
}

/**
 * Generate a professional SVG logo.
 */
export function generateLogoSvg(params: LogoParams): string {
  const p = applyDefaults(params);
  const w = Math.max(48, p.width);
  const h = Math.max(48, p.height);
  const cx = w / 2;
  const cy = h / 2;

  // Clear space: enforce 10% safe zone when enabled (professional minimum)
  const clearSpaceRatio = p.enforceClearSpace ? 0.10 : 0.06;
  const pad = Math.max(8, Math.min(w, h) * clearSpaceRatio);
  const r = Math.min(w, h) / 2 - pad;

  // Palette compliance: snap primary/secondary to brand palette if provided
  let primaryColor = p.primary_color;
  let secondaryColor = p.secondary_color;
  if (p.brandPalette && p.brandPalette.length > 0) {
    primaryColor = snapToPalette(primaryColor, p.brandPalette);
    secondaryColor = snapToPalette(secondaryColor, p.brandPalette);
  }

  const displayText = p.text.length > 12 ? getInitials(p.text, 3) : p.text;
  const fontSize = calculateFontSize(displayText, r * 1.6, r * 1.6);

  const darkColor = darkenHex(primaryColor, 40);
  const lightColor = lightenHex(primaryColor, 30);
  const gradId = 'lg';
  const shadowId = 'shadow';

  const defs: string[] = [];
  let shapeFill = `fill="${esc(primaryColor)}"`;
  let shapeStroke = '';

  if (p.style === 'gradient' || p.style === 'layered') {
    defs.push(`<linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${esc(lightColor)}" />
      <stop offset="100%" stop-color="${esc(darkColor)}" />
    </linearGradient>`);
    shapeFill = `fill="url(#${gradId})"`;
  }

  if (p.style === 'outlined') {
    shapeFill = `fill="none"`;
    shapeStroke = ` stroke="${esc(primaryColor)}" stroke-width="${Math.max(2, Math.min(w, h) * 0.03)}"`;
  }

  defs.push(`<filter id="${shadowId}" x="-5%" y="-5%" width="110%" height="115%">
    <feDropShadow dx="0" dy="${Math.max(1, h * 0.015)}" stdDeviation="${Math.max(1, h * 0.02)}" flood-opacity="0.15" />
  </filter>`);

  const shapePath = buildShapePath(p.shape, w, h, pad);
  const styledShape = shapePath.replace('/>', ` ${shapeFill}${shapeStroke} filter="url(#${shadowId})" />`).replace('" />', `" ${shapeFill}${shapeStroke} filter="url(#${shadowId})" />`);

  const finalShape = applyFillToShape(shapePath, shapeFill, shapeStroke, shadowId);

  let bgIcon = '';
  if (p.style === 'layered' && displayText.length > 1) {
    bgIcon = buildIconElement(p.text, cx, cy, r * 2, secondaryColor);
  }

  const textColor = p.style === 'outlined' ? primaryColor : secondaryColor;
  const textWeight = displayText.length <= 3 ? '700' : '600';

  const textEl = displayText
    ? `<text x="${cx}" y="${cy}" dominant-baseline="central" text-anchor="middle" fill="${esc(textColor)}" font-family="system-ui, -apple-system, 'Segoe UI', sans-serif" font-size="${fontSize}" font-weight="${textWeight}" letter-spacing="${displayText.length <= 3 ? '2' : '0.5'}">${esc(displayText)}</text>`
    : '';

  const gridEl = p.showGrid ? buildGoldenGrid(w, h) : '';

  // Clear-space indicator: a dashed rect showing the safe zone (visible only with showGrid)
  const clearSpaceEl = p.showGrid
    ? `<rect x="${pad}" y="${pad}" width="${w - pad * 2}" height="${h - pad * 2}" fill="none" stroke="#00ff0033" stroke-width="0.5" stroke-dasharray="2,4" />`
    : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <title>${esc(p.text)} logo</title>
  <defs>
    ${defs.join('\n    ')}
  </defs>
  ${finalShape}
  ${bgIcon}
  ${textEl}
  ${gridEl}
  ${clearSpaceEl}
</svg>`;
}

function applyFillToShape(shapePath: string, fill: string, stroke: string, shadowId: string): string {
  const attrs = ` ${fill}${stroke} filter="url(#${shadowId})"`;
  if (shapePath.includes('/>')) {
    return shapePath.replace('/>', `${attrs} />`);
  }
  const tagMatch = shapePath.match(/^<(\w+)/);
  if (tagMatch) {
    return shapePath.replace(`<${tagMatch[1]}`, `<${tagMatch[1]}${attrs}`);
  }
  return shapePath;
}

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
