import chroma from 'chroma-js';

export interface PaletteOptions {
  baseColor?: string;
  harmony?: 'complementary' | 'analogous' | 'triadic' | 'split-complementary' | 'tetradic';
  count?: number;
}

export interface PaletteResult {
  colors: Array<{ hex: string; name: string }>;
  harmony: string;
  contrastPairs: Array<{
    fg: string;
    bg: string;
    ratio: number;
    wcagAA: boolean;
    wcagAAA: boolean;
  }>;
}

const COLOR_NAMES = ['Primary', 'Secondary', 'Accent', 'Highlight', 'Muted'];

function getHarmonyHues(baseHue: number, harmony: PaletteOptions['harmony']): number[] {
  switch (harmony) {
    case 'complementary':
      return [baseHue, (baseHue + 180) % 360];
    case 'analogous':
      return [(baseHue - 30 + 360) % 360, baseHue, (baseHue + 30) % 360];
    case 'triadic':
      return [baseHue, (baseHue + 120) % 360, (baseHue + 240) % 360];
    case 'split-complementary':
      return [baseHue, (baseHue + 150) % 360, (baseHue + 210) % 360];
    case 'tetradic':
      return [baseHue, (baseHue + 90) % 360, (baseHue + 180) % 360, (baseHue + 270) % 360];
    default:
      return [baseHue, (baseHue + 180) % 360];
  }
}

export function generateHarmoniousPalette(options: PaletteOptions): PaletteResult {
  const baseColor = options.baseColor ?? '#2563eb';
  const harmony = options.harmony ?? 'complementary';
  const count = Math.max(2, Math.min(options.count ?? 5, 20));

  const base = chroma(baseColor);
  const [, baseSat, baseLight] = base.hsl();
  const baseHue = base.get('hsl.h') || 0;

  const hues = getHarmonyHues(baseHue, harmony);

  const keyColors = hues.map((h) =>
    chroma.hsl(h, isNaN(baseSat) ? 0.6 : baseSat, isNaN(baseLight) ? 0.5 : baseLight)
  );

  let palette: chroma.Color[];
  if (keyColors.length >= count) {
    palette = keyColors.slice(0, count);
  } else {
    const scale = chroma.scale(keyColors).mode('lab').colors(count);
    palette = scale.map((c) => chroma(c));
  }

  const colors = palette.map((c, i) => ({
    hex: c.hex(),
    name: COLOR_NAMES[i] ?? `Color ${i + 1}`,
  }));

  const contrastPairs: PaletteResult['contrastPairs'] = [];
  for (let i = 0; i < colors.length; i++) {
    for (let j = i + 1; j < colors.length; j++) {
      const ratio = chroma.contrast(colors[i].hex, colors[j].hex);
      contrastPairs.push({
        fg: colors[i].hex,
        bg: colors[j].hex,
        ratio: Math.round(ratio * 100) / 100,
        wcagAA: ratio >= 4.5,
        wcagAAA: ratio >= 7.0,
      });
    }
  }

  return { colors, harmony, contrastPairs };
}

export function checkContrast(
  fg: string,
  bg: string
): { ratio: number; wcagAA: boolean; wcagAAA: boolean } {
  const ratio = chroma.contrast(fg, bg);
  return {
    ratio: Math.round(ratio * 100) / 100,
    wcagAA: ratio >= 4.5,
    wcagAAA: ratio >= 7.0,
  };
}

export function generateNeutralScale(baseHue?: number): Record<string, string> {
  const shades: Record<string, string> = {};
  const steps = [
    { key: '50', lightness: 0.97 },
    { key: '100', lightness: 0.93 },
    { key: '200', lightness: 0.86 },
    { key: '300', lightness: 0.74 },
    { key: '400', lightness: 0.60 },
    { key: '500', lightness: 0.46 },
    { key: '600', lightness: 0.35 },
    { key: '700', lightness: 0.25 },
    { key: '800', lightness: 0.16 },
    { key: '900', lightness: 0.09 },
  ];

  for (const { key, lightness } of steps) {
    let color = chroma.hsl(0, 0, lightness);
    if (baseHue !== undefined) {
      const tint = chroma.hsl(baseHue, 0.1, lightness);
      color = chroma.mix(color, tint, 0.3, 'lab');
    }
    shades[key] = color.hex();
  }

  return shades;
}

export function suggestAccessiblePair(background: string): string {
  const bg = chroma(background);

  if (chroma.contrast(bg, 'black') >= 4.5) return '#000000';
  if (chroma.contrast(bg, 'white') >= 4.5) return '#ffffff';

  for (let amount = 0.5; amount <= 4.0; amount += 0.5) {
    const darker = bg.darken(amount);
    if (chroma.contrast(darker, bg) >= 4.5) return darker.hex();
  }

  for (let amount = 0.5; amount <= 4.0; amount += 0.5) {
    const lighter = bg.brighten(amount);
    if (chroma.contrast(lighter, bg) >= 4.5) return lighter.hex();
  }

  return chroma.contrast(bg, 'black') > chroma.contrast(bg, 'white')
    ? '#000000'
    : '#ffffff';
}
