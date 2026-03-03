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
}

const DEFAULTS: Required<LogoParams> = {
  text: 'Logo',
  shape: 'circle',
  primary_color: '#2563eb',
  secondary_color: '#ffffff',
  width: 200,
  height: 200,
  style: 'gradient',
};

function applyDefaults(params: LogoParams): Required<LogoParams> {
  return {
    text: params.text ?? DEFAULTS.text,
    shape: (params.shape ?? DEFAULTS.shape) as LogoShape,
    primary_color: params.primary_color ?? DEFAULTS.primary_color,
    secondary_color: params.secondary_color ?? DEFAULTS.secondary_color,
    width: params.width ?? DEFAULTS.width,
    height: params.height ?? DEFAULTS.height,
    style: (params.style as Required<LogoParams>['style']) ?? DEFAULTS.style,
  };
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
  const pad = Math.max(8, Math.min(w, h) * 0.06);
  const r = Math.min(w, h) / 2 - pad;

  const displayText = p.text.length > 12 ? getInitials(p.text, 3) : p.text;
  const fontSize = calculateFontSize(displayText, r * 1.6, r * 1.6);

  const darkColor = darkenHex(p.primary_color, 40);
  const lightColor = lightenHex(p.primary_color, 30);
  const gradId = 'lg';
  const shadowId = 'shadow';

  const defs: string[] = [];
  let shapeFill = `fill="${esc(p.primary_color)}"`;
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
    shapeStroke = ` stroke="${esc(p.primary_color)}" stroke-width="${Math.max(2, Math.min(w, h) * 0.03)}"`;
  }

  defs.push(`<filter id="${shadowId}" x="-5%" y="-5%" width="110%" height="115%">
    <feDropShadow dx="0" dy="${Math.max(1, h * 0.015)}" stdDeviation="${Math.max(1, h * 0.02)}" flood-opacity="0.15" />
  </filter>`);

  const shapePath = buildShapePath(p.shape, w, h, pad);
  const styledShape = shapePath.replace('/>', ` ${shapeFill}${shapeStroke} filter="url(#${shadowId})" />`).replace('" />', `" ${shapeFill}${shapeStroke} filter="url(#${shadowId})" />`);

  const finalShape = applyFillToShape(shapePath, shapeFill, shapeStroke, shadowId);

  let bgIcon = '';
  if (p.style === 'layered' && displayText.length > 1) {
    bgIcon = buildIconElement(p.text, cx, cy, r * 2, p.secondary_color);
  }

  const textColor = p.style === 'outlined' ? p.primary_color : p.secondary_color;
  const textWeight = displayText.length <= 3 ? '700' : '600';

  const textEl = displayText
    ? `<text x="${cx}" y="${cy}" dominant-baseline="central" text-anchor="middle" fill="${esc(textColor)}" font-family="system-ui, -apple-system, 'Segoe UI', sans-serif" font-size="${fontSize}" font-weight="${textWeight}" letter-spacing="${displayText.length <= 3 ? '2' : '0.5'}">${esc(displayText)}</text>`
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
