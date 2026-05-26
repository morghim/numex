/**
 * Logo Lockups Service: generates standard layout arrangements from a base SVG.
 * Produces primary, horizontal, stacked, mark-only, and wordmark lockups
 * so a brand has consistent logo usage across all contexts.
 */

export type LockupType = 'primary' | 'horizontal' | 'stacked' | 'mark-only' | 'wordmark';

export interface LogoLockup {
  type: LockupType;
  svg: string;
  width: number;
  height: number;
  description: string;
}

interface ViewBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

function parseViewBox(svg: string): ViewBox {
  const match = svg.match(/viewBox=["']([^"']+)["']/);
  if (match) {
    const [x, y, width, height] = match[1].split(/\s+/).map(Number);
    return { x, y, width, height };
  }
  const w = Number(svg.match(/width=["'](\d+)["']/)?.[1] ?? 200);
  const h = Number(svg.match(/height=["'](\d+)["']/)?.[1] ?? 200);
  return { x: 0, y: 0, width: w, height: h };
}

export function extractMarkElements(svg: string): string {
  const inner = svg.match(/<svg[^>]*>([\s\S]*)<\/svg>/)?.[1] ?? '';
  return inner
    .replace(/<text[\s\S]*?<\/text>/gi, '')
    .replace(/<text[^/]*\/>/gi, '')
    .trim();
}

export function extractTextContent(svg: string): string {
  const matches = svg.match(/<text[^>]*>([\s\S]*?)<\/text>/gi);
  if (!matches || matches.length === 0) return '';
  const first = matches[0];
  const content = first.match(/>([^<]+)</)?.[1] ?? '';
  return content.trim();
}

function svgOpen(width: number, height: number): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`;
}

function buildPrimary(svg: string, _brandName: string): LogoLockup {
  const vb = parseViewBox(svg);
  const size = 200;
  const inner = svg.match(/<svg[^>]*>([\s\S]*)<\/svg>/)?.[1] ?? '';

  const out = [
    svgOpen(size, size),
    `<title>Primary logo</title>`,
    `<g transform="scale(${size / vb.width}, ${size / vb.height})">`,
    inner,
    `</g>`,
    `</svg>`,
  ].join('\n');

  return { type: 'primary', svg: out, width: size, height: size, description: 'Primary logo at 1:1 square ratio' };
}

function buildHorizontal(svg: string, brandName: string, color: string, fontFamily: string): LogoLockup {
  const width = 600;
  const height = 200;
  const markSize = 160;
  const vb = parseViewBox(svg);
  const mark = extractMarkElements(svg);
  const defs = svg.match(/<defs>[\s\S]*?<\/defs>/)?.[0] ?? '';
  const scale = markSize / Math.max(vb.width, vb.height);
  const markOffsetY = (height - vb.height * scale) / 2;

  const out = [
    svgOpen(width, height),
    `<title>${brandName} – horizontal lockup</title>`,
    defs,
    `<g transform="translate(20, ${markOffsetY}) scale(${scale})">`,
    mark,
    `</g>`,
    `<text x="${markSize + 60}" y="${height / 2}" dominant-baseline="central" font-family="${fontFamily}" font-size="48" font-weight="700" fill="${color}">${brandName}</text>`,
    `</svg>`,
  ].join('\n');

  return { type: 'horizontal', svg: out, width, height, description: 'Horizontal lockup with mark left and wordmark right (3:1)' };
}

function buildStacked(svg: string, brandName: string, color: string, fontFamily: string): LogoLockup {
  const width = 200;
  const height = 240;
  const markSize = 140;
  const vb = parseViewBox(svg);
  const mark = extractMarkElements(svg);
  const defs = svg.match(/<defs>[\s\S]*?<\/defs>/)?.[0] ?? '';
  const scale = markSize / Math.max(vb.width, vb.height);
  const markOffsetX = (width - vb.width * scale) / 2;

  const out = [
    svgOpen(width, height),
    `<title>${brandName} – stacked lockup</title>`,
    defs,
    `<g transform="translate(${markOffsetX}, 10) scale(${scale})">`,
    mark,
    `</g>`,
    `<text x="${width / 2}" y="210" text-anchor="middle" dominant-baseline="central" font-family="${fontFamily}" font-size="24" font-weight="700" fill="${color}">${brandName}</text>`,
    `</svg>`,
  ].join('\n');

  return { type: 'stacked', svg: out, width, height, description: 'Stacked lockup with mark on top and wordmark below (1:1.2)' };
}

function buildMarkOnly(svg: string, brandName: string): LogoLockup {
  const size = 200;
  const vb = parseViewBox(svg);
  const mark = extractMarkElements(svg);
  const defs = svg.match(/<defs>[\s\S]*?<\/defs>/)?.[0] ?? '';
  const scale = size / Math.max(vb.width, vb.height);

  const out = [
    svgOpen(size, size),
    `<title>${brandName} – mark only</title>`,
    defs,
    `<g transform="scale(${scale})">`,
    mark,
    `</g>`,
    `</svg>`,
  ].join('\n');

  return { type: 'mark-only', svg: out, width: size, height: size, description: 'Mark-only lockup — icon/symbol with no text' };
}

function buildWordmark(brandName: string, color: string, fontFamily: string): LogoLockup {
  const width = 600;
  const height = 200;

  const out = [
    svgOpen(width, height),
    `<title>${brandName} – wordmark</title>`,
    `<rect width="${width}" height="${height}" fill="none" />`,
    `<text x="${width / 2}" y="${height / 2}" text-anchor="middle" dominant-baseline="central" font-family="${fontFamily}" font-size="64" font-weight="700" letter-spacing="2" fill="${color}">${brandName}</text>`,
    `</svg>`,
  ].join('\n');

  return { type: 'wordmark', svg: out, width, height, description: 'Wordmark-only lockup — text logo with clean typography (3:1)' };
}

export function generateLockups(
  baseSvg: string,
  brandName: string,
  primaryColor?: string,
  fontFamily?: string,
): LogoLockup[] {
  const color = primaryColor ?? '#2563eb';
  const font = fontFamily ?? 'system-ui, sans-serif';

  return [
    buildPrimary(baseSvg, brandName),
    buildHorizontal(baseSvg, brandName, color, font),
    buildStacked(baseSvg, brandName, color, font),
    buildMarkOnly(baseSvg, brandName),
    buildWordmark(brandName, color, font),
  ];
}
