/**
 * Logo Variants Service: generates standard brand variants from a source SVG.
 * Produces reversed (inverted colors), monochrome (single color),
 * grayscale, dark-mode, and knockout (transparent background) versions.
 */

import chroma from 'chroma-js';

export type VariantType =
  | 'reversed'
  | 'monochrome-black'
  | 'monochrome-white'
  | 'grayscale'
  | 'dark-mode'
  | 'knockout';

export interface LogoVariant {
  type: VariantType;
  svg: string;
  description: string;
  useCase: string;
}

export interface VariantOptions {
  types?: VariantType[];
  darkBackground?: string;
  monochromeColor?: string;
}

const ALL_VARIANTS: VariantType[] = [
  'reversed',
  'monochrome-black',
  'monochrome-white',
  'grayscale',
  'dark-mode',
  'knockout',
];

function extractHexColors(svg: string): string[] {
  const pattern = /#(?:[0-9a-fA-F]{3}){1,2}\b/g;
  const colors = new Set<string>();
  let m: RegExpExecArray | null;
  while ((m = pattern.exec(svg)) !== null) {
    let hex = m[0].toLowerCase();
    if (hex.length === 4) hex = `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`;
    colors.add(hex);
  }
  return Array.from(colors);
}

function replaceColor(svg: string, from: string, to: string): string {
  const short3 = from.length === 7
    ? `#${from[1]}${from[3]}${from[5]}`
    : from;

  let result = svg.replace(new RegExp(escapeRegex(from), 'gi'), to);
  if (short3 !== from && short3.length === 4) {
    result = result.replace(new RegExp(escapeRegex(short3), 'gi'), to);
  }
  return result;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function replaceAllColors(svg: string, colorMap: Map<string, string>): string {
  let result = svg;
  for (const [from, to] of colorMap) {
    result = replaceColor(result, from, to);
  }
  return result;
}

function invertColor(hex: string): string {
  try {
    const [r, g, b] = chroma(hex).rgb();
    return chroma(255 - r, 255 - g, 255 - b).hex();
  } catch {
    return hex;
  }
}

function toGrayscale(hex: string): string {
  try {
    const [r, g, b] = chroma(hex).rgb();
    const gray = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
    return chroma(gray, gray, gray).hex();
  } catch {
    return hex;
  }
}

function toDarkMode(hex: string, darkBg: string): string {
  try {
    const c = chroma(hex);
    const lum = c.luminance();

    // Very dark colors → lighten to be visible on dark background
    if (lum < 0.15) {
      return c.brighten(2.5).hex();
    }
    // Very light colors (likely backgrounds) → replace with dark bg
    if (lum > 0.85) {
      return darkBg;
    }
    // Mid-range → boost saturation slightly and adjust lightness
    const [h, s, l] = c.hsl();
    const newL = Math.min(0.8, l + 0.2);
    return chroma.hsl(h || 0, Math.min(1, (isNaN(s) ? 0.5 : s) * 1.1), newL).hex();
  } catch {
    return hex;
  }
}

/**
 * Generate all requested logo variants from a source SVG.
 */
export function generateLogoVariants(
  svgContent: string,
  options: VariantOptions = {}
): LogoVariant[] {
  const types = options.types ?? ALL_VARIANTS;
  const darkBg = options.darkBackground ?? '#1a1a2e';
  const monoColor = options.monochromeColor;
  const colors = extractHexColors(svgContent);
  const variants: LogoVariant[] = [];

  for (const type of types) {
    switch (type) {
      case 'reversed': {
        const colorMap = new Map<string, string>();
        for (const c of colors) colorMap.set(c, invertColor(c));
        variants.push({
          type: 'reversed',
          svg: replaceAllColors(svgContent, colorMap),
          description: 'Color-inverted version for light/dark background swaps',
          useCase: 'Use on backgrounds opposite to the primary version',
        });
        break;
      }

      case 'monochrome-black': {
        const colorMap = new Map<string, string>();
        const monoBlack = monoColor ?? '#000000';
        for (const c of colors) colorMap.set(c, monoBlack);
        variants.push({
          type: 'monochrome-black',
          svg: replaceAllColors(svgContent, colorMap),
          description: 'Single-color black version',
          useCase: 'Print, fax, newspaper, stamps, single-color contexts',
        });
        break;
      }

      case 'monochrome-white': {
        const colorMap = new Map<string, string>();
        for (const c of colors) colorMap.set(c, '#ffffff');
        variants.push({
          type: 'monochrome-white',
          svg: replaceAllColors(svgContent, colorMap),
          description: 'Single-color white version for dark backgrounds',
          useCase: 'Dark backgrounds, overlays, merchandise',
        });
        break;
      }

      case 'grayscale': {
        const colorMap = new Map<string, string>();
        for (const c of colors) colorMap.set(c, toGrayscale(c));
        variants.push({
          type: 'grayscale',
          svg: replaceAllColors(svgContent, colorMap),
          description: 'Grayscale version preserving luminance relationships',
          useCase: 'Formal documents, disabled states, grayscale print',
        });
        break;
      }

      case 'dark-mode': {
        const colorMap = new Map<string, string>();
        for (const c of colors) colorMap.set(c, toDarkMode(c, darkBg));
        variants.push({
          type: 'dark-mode',
          svg: replaceAllColors(svgContent, colorMap),
          description: 'Optimized for dark backgrounds with boosted contrast',
          useCase: 'Dark-mode UIs, dark-themed apps and websites',
        });
        break;
      }

      case 'knockout': {
        // Remove background fill, keep foreground elements
        let knocked = svgContent;
        // Remove fill from the first shape (assumed to be background)
        knocked = knocked.replace(
          /(fill="url\(#[^"]+\)")/,
          'fill="none"'
        );
        if (!knocked.includes('fill="none"')) {
          const firstFill = colors[0];
          if (firstFill) {
            knocked = replaceColor(knocked, firstFill, 'none');
          }
        }
        variants.push({
          type: 'knockout',
          svg: knocked,
          description: 'Transparent background version (knockout)',
          useCase: 'Overlays, watermarks, compositing on photos',
        });
        break;
      }
    }
  }

  return variants;
}
