import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

import {
  extractTheme,
  extractCssCustomProperties,
  extractScssVariables,
  extractJsThemeColors,
  extractHtmlBranding,
} from '../theme-extractor.service.js';

function makeWorkspace(): string {
  return mkdtempSync(join(tmpdir(), 'theme-ext-'));
}

describe('extractCssCustomProperties', () => {
  it('extracts CSS custom properties with hex values', () => {
    const css = `:root {
      --primary: #2563eb;
      --secondary: #64748b;
      --accent: #f59e0b;
      --font-size: 16px;
    }`;
    const colors = extractCssCustomProperties(css, 'test.css');
    expect(colors.length).toBe(3);
    expect(colors[0]).toEqual({ name: 'primary', value: '#2563eb', source: 'test.css' });
    expect(colors[1]).toEqual({ name: 'secondary', value: '#64748b', source: 'test.css' });
    expect(colors[2]).toEqual({ name: 'accent', value: '#f59e0b', source: 'test.css' });
  });

  it('handles 3-digit hex values', () => {
    const css = ':root { --brand: #f00; }';
    const colors = extractCssCustomProperties(css, 'test.css');
    expect(colors.length).toBe(1);
    expect(colors[0].value).toBe('#f00');
  });

  it('returns empty for no hex colors', () => {
    const css = ':root { --spacing: 1rem; --font: sans-serif; }';
    const colors = extractCssCustomProperties(css, 'test.css');
    expect(colors.length).toBe(0);
  });
});

describe('extractScssVariables', () => {
  it('extracts SCSS variables with hex values', () => {
    const scss = `$primary: #2563eb;
$brand-dark: #1e293b;
$spacing: 8px;`;
    const colors = extractScssVariables(scss, '_variables.scss');
    expect(colors.length).toBe(2);
    expect(colors[0]).toEqual({ name: 'primary', value: '#2563eb', source: '_variables.scss' });
    expect(colors[1]).toEqual({ name: 'brand-dark', value: '#1e293b', source: '_variables.scss' });
  });
});

describe('extractJsThemeColors', () => {
  it('extracts colors from JS object literals', () => {
    const js = `export const theme = {
      primary: '#2563eb',
      secondary: '#64748b',
      fontSize: 16,
    };`;
    const colors = extractJsThemeColors(js, 'theme.ts');
    expect(colors.length).toBe(2);
    expect(colors[0].name).toBe('primary');
    expect(colors[0].value).toBe('#2563eb');
  });

  it('handles quoted keys', () => {
    const js = `{ "brand-blue": "#1e40af", "brand-red": "#dc2626" }`;
    const colors = extractJsThemeColors(js, 'theme.js');
    expect(colors.length).toBe(2);
  });
});

describe('extractHtmlBranding', () => {
  it('extracts theme-color meta tag', () => {
    const html = '<meta name="theme-color" content="#2563eb">';
    const result = extractHtmlBranding(html);
    expect(result.themeColor).toBe('#2563eb');
  });

  it('extracts application-name meta tag', () => {
    const html = '<meta name="application-name" content="MyApp">';
    const result = extractHtmlBranding(html);
    expect(result.appName).toBe('MyApp');
  });

  it('extracts favicon link tags', () => {
    const html = `
      <link rel="icon" href="/favicon.ico">
      <link rel="apple-touch-icon" href="/apple-touch-icon.png">
    `;
    const result = extractHtmlBranding(html);
    expect(result.favicons.length).toBe(2);
    expect(result.favicons).toContain('/favicon.ico');
    expect(result.favicons).toContain('/apple-touch-icon.png');
  });

  it('returns undefined for missing fields', () => {
    const html = '<html><head></head></html>';
    const result = extractHtmlBranding(html);
    expect(result.themeColor).toBeUndefined();
    expect(result.appName).toBeUndefined();
    expect(result.favicons.length).toBe(0);
  });
});

describe('extractTheme (integration)', () => {
  let ws: string;

  beforeEach(() => { ws = makeWorkspace(); });
  afterEach(() => { rmSync(ws, { recursive: true, force: true }); });

  it('returns empty result for workspace with no theme files', async () => {
    const result = await extractTheme(ws);
    expect(result.colors.length).toBe(0);
    expect(result.manifest.existingFavicons.length).toBe(0);
  });

  it('extracts colors from CSS custom properties', async () => {
    mkdirSync(join(ws, 'src'), { recursive: true });
    writeFileSync(join(ws, 'src', 'globals.css'), ':root { --primary: #2563eb; --accent: #f59e0b; }');

    const result = await extractTheme(ws);
    expect(result.colors.length).toBe(2);
    expect(result.colors[0].name).toBe('primary');
    expect(result.colors[0].value).toBe('#2563eb');
  });

  it('extracts colors from SCSS variables', async () => {
    mkdirSync(join(ws, 'src', 'styles'), { recursive: true });
    writeFileSync(join(ws, 'src', 'styles', '_variables.scss'), '$brand: #dc2626;\n$dark: #1e293b;');

    const result = await extractTheme(ws);
    expect(result.colors.length).toBe(2);
    expect(result.colors.some((c) => c.name === 'brand')).toBe(true);
  });

  it('extracts colors from JS theme file', async () => {
    mkdirSync(join(ws, 'src'), { recursive: true });
    writeFileSync(join(ws, 'src', 'theme.ts'), `export const colors = { primary: '#4f46e5' };`);

    const result = await extractTheme(ws);
    expect(result.colors.some((c) => c.value === '#4f46e5')).toBe(true);
  });

  it('extracts manifest branding', async () => {
    writeFileSync(join(ws, 'manifest.json'), JSON.stringify({
      name: 'Test App',
      theme_color: '#2563eb',
      background_color: '#ffffff',
      icons: [
        { src: '/icon-192.png', sizes: '192x192' },
        { src: '/icon-512.png', sizes: '512x512' },
      ],
    }));

    const result = await extractTheme(ws);
    expect(result.manifest.appName).toBe('Test App');
    expect(result.manifest.themeColor).toBe('#2563eb');
    expect(result.manifest.backgroundColor).toBe('#ffffff');
    expect(result.manifest.existingFavicons.length).toBe(2);
  });

  it('extracts theme-color from HTML', async () => {
    writeFileSync(join(ws, 'index.html'), `
      <!DOCTYPE html>
      <html>
      <head>
        <meta name="theme-color" content="#2563eb">
        <meta name="application-name" content="MyApp">
        <link rel="icon" href="/favicon.ico">
      </head>
      <body></body>
      </html>
    `);

    const result = await extractTheme(ws);
    expect(result.manifest.themeColor).toBe('#2563eb');
    expect(result.manifest.appName).toBe('MyApp');
    expect(result.manifest.existingFavicons.length).toBe(1);
    expect(result.colors.some((c) => c.name === 'theme-color')).toBe(true);
  });

  it('deduplicates colors from multiple sources', async () => {
    mkdirSync(join(ws, 'src'), { recursive: true });
    writeFileSync(join(ws, 'src', 'globals.css'), ':root { --primary: #2563eb; }');
    writeFileSync(join(ws, 'manifest.json'), JSON.stringify({
      name: 'App',
      theme_color: '#2563eb',
    }));

    const result = await extractTheme(ws);
    const primaryColors = result.colors.filter((c) => c.value === '#2563eb');
    const uniqueKeys = new Set(primaryColors.map((c) => `${c.name}:${c.value}`));
    expect(uniqueKeys.size).toBe(primaryColors.length);
  });

  it('merges manifest and HTML branding (manifest takes priority)', async () => {
    writeFileSync(join(ws, 'manifest.json'), JSON.stringify({
      name: 'ManifestApp',
      theme_color: '#ff0000',
    }));
    writeFileSync(join(ws, 'index.html'), `
      <meta name="theme-color" content="#00ff00">
      <meta name="application-name" content="HtmlApp">
    `);

    const result = await extractTheme(ws);
    expect(result.manifest.appName).toBe('ManifestApp');
    expect(result.manifest.themeColor).toBe('#ff0000');
  });
});
