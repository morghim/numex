/**
 * Dark Mode Palette Service: auto-generates a dark-mode color palette
 * from a light-mode palette following Material Design 3 tonal guidelines.
 *
 * Standards:
 * - WCAG 2.1 contrast minimums on dark backgrounds
 * - Material Design 3 tonal palette approach
 * - Apple HIG dark-mode color adaptation rules
 */

import chroma from 'chroma-js';

export interface DarkModeColors {
  background: string;
  surface: string;
  surfaceVariant: string;
  primary: string;
  secondary: string;
  accent: string;
  text: string;
  textSecondary: string;
  border: string;
  error: string;
  success: string;
  warning: string;
}

export interface DarkModePaletteResult {
  light: Partial<DarkModeColors>;
  dark: DarkModeColors;
  contrastReport: Array<{
    element: string;
    foreground: string;
    background: string;
    ratio: number;
    meetsAA: boolean;
    meetsAAA: boolean;
  }>;
}

export interface LightPaletteInput {
  primary: string;
  secondary?: string;
  accent?: string;
  background?: string;
  text?: string;
  error?: string;
  success?: string;
  warning?: string;
}

function ensureContrast(fg: string, bg: string, minRatio: number = 4.5): string {
  let color = chroma(fg);
  const bgColor = chroma(bg);
  let ratio = chroma.contrast(color, bgColor);

  if (ratio >= minRatio) return color.hex();

  const bgLum = bgColor.luminance();
  const direction = bgLum < 0.5 ? 'brighten' : 'darken';

  for (let step = 0.2; step <= 5.0; step += 0.2) {
    color = direction === 'brighten' ? chroma(fg).brighten(step) : chroma(fg).darken(step);
    ratio = chroma.contrast(color, bgColor);
    if (ratio >= minRatio) return color.hex();
  }

  return bgLum < 0.5 ? '#ffffff' : '#000000';
}

function adaptForDark(lightColor: string, darkBg: string): string {
  try {
    const c = chroma(lightColor);
    const [h, s, l] = c.hsl();

    // Increase lightness and slightly boost saturation for vibrancy on dark bg
    const newL = Math.min(0.85, Math.max(0.5, 1 - l + 0.15));
    const newS = Math.min(1, (isNaN(s) ? 0.5 : s) * 1.15);
    const adapted = chroma.hsl(isNaN(h) ? 0 : h, newS, newL);

    return ensureContrast(adapted.hex(), darkBg, 4.5);
  } catch {
    return lightColor;
  }
}

/**
 * Generate a complete dark-mode palette from a light-mode palette.
 */
export function generateDarkPalette(input: LightPaletteInput): DarkModePaletteResult {
  const primary = input.primary;
  const secondary = input.secondary ?? chroma(primary).set('hsl.h', '+30').hex();
  const accent = input.accent ?? chroma(primary).set('hsl.h', '+180').hex();
  const lightBg = input.background ?? '#ffffff';
  const lightText = input.text ?? '#111111';

  // Material Design 3 dark surface colors
  const darkBg = '#121212';
  const darkSurface = '#1e1e1e';
  const darkSurfaceVariant = '#2c2c2c';

  const darkPrimary = adaptForDark(primary, darkBg);
  const darkSecondary = adaptForDark(secondary, darkBg);
  const darkAccent = adaptForDark(accent, darkBg);

  const darkText = ensureContrast('#e0e0e0', darkBg, 7);
  const darkTextSecondary = ensureContrast('#a0a0a0', darkBg, 4.5);
  const darkBorder = '#333333';

  const darkError = adaptForDark(input.error ?? '#ef4444', darkBg);
  const darkSuccess = adaptForDark(input.success ?? '#22c55e', darkBg);
  const darkWarning = adaptForDark(input.warning ?? '#eab308', darkBg);

  const dark: DarkModeColors = {
    background: darkBg,
    surface: darkSurface,
    surfaceVariant: darkSurfaceVariant,
    primary: darkPrimary,
    secondary: darkSecondary,
    accent: darkAccent,
    text: darkText,
    textSecondary: darkTextSecondary,
    border: darkBorder,
    error: darkError,
    success: darkSuccess,
    warning: darkWarning,
  };

  const contrastReport = [
    { element: 'text-on-background', foreground: dark.text, background: dark.background },
    { element: 'text-secondary-on-background', foreground: dark.textSecondary, background: dark.background },
    { element: 'primary-on-background', foreground: dark.primary, background: dark.background },
    { element: 'secondary-on-background', foreground: dark.secondary, background: dark.background },
    { element: 'accent-on-surface', foreground: dark.accent, background: dark.surface },
    { element: 'text-on-surface', foreground: dark.text, background: dark.surface },
    { element: 'error-on-background', foreground: dark.error, background: dark.background },
    { element: 'success-on-background', foreground: dark.success, background: dark.background },
    { element: 'warning-on-background', foreground: dark.warning, background: dark.background },
  ].map((pair) => {
    const ratio = Math.round(chroma.contrast(pair.foreground, pair.background) * 100) / 100;
    return { ...pair, ratio, meetsAA: ratio >= 4.5, meetsAAA: ratio >= 7 };
  });

  return {
    light: {
      primary,
      secondary,
      accent,
      background: lightBg,
      text: lightText,
      error: input.error,
      success: input.success,
      warning: input.warning,
    },
    dark,
    contrastReport,
  };
}

/**
 * Generate CSS custom properties for dark mode.
 */
export function generateDarkModeCss(palette: DarkModePaletteResult): string {
  const d = palette.dark;
  return `:root[data-theme="dark"],
.dark {
  --color-background: ${d.background};
  --color-surface: ${d.surface};
  --color-surface-variant: ${d.surfaceVariant};
  --color-primary: ${d.primary};
  --color-secondary: ${d.secondary};
  --color-accent: ${d.accent};
  --color-text: ${d.text};
  --color-text-secondary: ${d.textSecondary};
  --color-border: ${d.border};
  --color-error: ${d.error};
  --color-success: ${d.success};
  --color-warning: ${d.warning};
}

@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    --color-background: ${d.background};
    --color-surface: ${d.surface};
    --color-surface-variant: ${d.surfaceVariant};
    --color-primary: ${d.primary};
    --color-secondary: ${d.secondary};
    --color-accent: ${d.accent};
    --color-text: ${d.text};
    --color-text-secondary: ${d.textSecondary};
    --color-border: ${d.border};
    --color-error: ${d.error};
    --color-success: ${d.success};
    --color-warning: ${d.warning};
  }
}`;
}
