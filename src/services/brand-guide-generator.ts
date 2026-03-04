import * as fs from 'fs/promises';
import * as path from 'path';
import type { BrandKitOutput } from './design.service.types.js';
import { logger } from '../utils/logger.js';

export function generateBrandGuideHtml(
  projectName: string,
  brandKit: BrandKitOutput,
  logoSvgContent?: string,
): string {
  const { palette, typography, spacing, borderRadius, logoUsage } = brandKit;
  const primary = palette.primary.hex;
  const secondary = palette.secondary.hex;
  const accent = palette.accent.hex;
  const neutralBg = palette.neutral['50'] ?? '#fafafa';
  const neutralText = palette.neutral['900'] ?? '#111111';
  const neutralMuted = palette.neutral['500'] ?? '#6b7280';

  const neutralSwatches = Object.entries(palette.neutral)
    .map(
      ([key, hex]) =>
        `<div class="swatch" style="background:${hex}"><span class="swatch-label" style="color:${parseInt(key) > 400 ? '#fff' : '#000'}">${key}<br>${hex}</span></div>`,
    )
    .join('\n');

  const semanticColors = [
    { name: 'Success', hex: palette.success },
    { name: 'Warning', hex: palette.warning },
    { name: 'Error', hex: palette.error },
    { name: 'Info', hex: palette.info },
  ];

  const semanticSwatches = semanticColors
    .map(
      (c) =>
        `<div class="swatch" style="background:${c.hex}"><span class="swatch-label" style="color:#fff">${c.name}<br>${c.hex}</span></div>`,
    )
    .join('\n');

  const dontsHtml = logoUsage.donts.map((d) => `<li>${d}</li>`).join('\n');

  const typeScaleHtml = Object.entries(typography.scale)
    .map(
      ([name, size]) =>
        `<div class="type-scale-row"><span class="type-scale-name">${name}</span><span class="type-scale-sample" style="font-size:${size}">${size}</span></div>`,
    )
    .join('\n');

  const spacingHtml = spacing.scale
    .map((s) => {
      const val = `${s}${spacing.unit}`;
      return `<div class="spacing-item"><div class="spacing-block" style="width:${val};height:${val}"></div><span>${val}</span></div>`;
    })
    .join('\n');

  const borderRadiusHtml = Object.entries(borderRadius)
    .map(
      ([name, val]) =>
        `<div class="radius-item"><div class="radius-block" style="border-radius:${val}"></div><span>${name}: ${val}</span></div>`,
    )
    .join('\n');

  const logoSection = logoSvgContent
    ? `<div class="logo-display">${logoSvgContent}</div>`
    : `<p class="muted">No logo provided.</p>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${projectName} — Brand Guidelines</title>
<style>
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: ${typography.body.fontFamily}, system-ui, sans-serif; color: ${neutralText}; background: ${neutralBg}; line-height: 1.6; }
  .container { max-width: 960px; margin: 0 auto; padding: 2rem; }
  header { background: ${primary}; color: #fff; padding: 3rem 2rem; text-align: center; }
  header h1 { font-family: ${typography.heading.fontFamily}, system-ui, sans-serif; font-size: 2.5rem; margin-bottom: 0.25rem; }
  header p { opacity: 0.85; font-size: 1.1rem; }
  section { background: #fff; border-radius: 8px; padding: 2rem; margin: 1.5rem 0; box-shadow: 0 1px 3px rgba(0,0,0,0.08); }
  h2 { font-family: ${typography.heading.fontFamily}, system-ui, sans-serif; color: ${primary}; font-size: 1.5rem; margin-bottom: 1rem; padding-bottom: 0.5rem; border-bottom: 2px solid ${primary}22; }
  h3 { font-size: 1.1rem; margin: 1rem 0 0.5rem; color: ${neutralMuted}; }
  .muted { color: ${neutralMuted}; }
  .logo-display { text-align: center; padding: 2rem; background: ${neutralBg}; border-radius: 8px; margin-bottom: 1rem; }
  .logo-display svg { max-width: 280px; max-height: 200px; }
  .usage-rules { display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; margin-top: 0.75rem; }
  .usage-rules .rule { padding: 0.5rem 0.75rem; background: ${neutralBg}; border-radius: 4px; }
  .donts-list { list-style: none; padding: 0; }
  .donts-list li { padding: 0.35rem 0; padding-left: 1.25rem; position: relative; }
  .donts-list li::before { content: "✕"; color: ${palette.error}; position: absolute; left: 0; font-weight: bold; }
  .swatches { display: flex; flex-wrap: wrap; gap: 0.75rem; margin-top: 0.75rem; }
  .swatch { width: 100px; height: 100px; border-radius: 8px; display: flex; align-items: flex-end; justify-content: center; padding: 0.5rem; box-shadow: 0 1px 2px rgba(0,0,0,0.1); }
  .swatch-label { font-size: 0.7rem; text-align: center; line-height: 1.3; }
  .type-sample { margin: 0.75rem 0; padding: 1rem; background: ${neutralBg}; border-radius: 4px; }
  .type-scale-row { display: flex; align-items: baseline; gap: 1rem; padding: 0.35rem 0; border-bottom: 1px solid ${neutralBg}; }
  .type-scale-name { width: 80px; font-size: 0.8rem; color: ${neutralMuted}; }
  .spacing-items { display: flex; flex-wrap: wrap; gap: 1rem; align-items: flex-end; margin-top: 0.75rem; }
  .spacing-item { text-align: center; font-size: 0.75rem; }
  .spacing-block { background: ${accent}; border-radius: 2px; }
  .radius-items { display: flex; flex-wrap: wrap; gap: 1rem; margin-top: 0.75rem; }
  .radius-item { text-align: center; font-size: 0.75rem; }
  .radius-block { width: 60px; height: 60px; background: ${primary}; }
</style>
</head>
<body>
<header>
  <h1>${projectName}</h1>
  <p>Brand Guidelines</p>
</header>
<div class="container">

<section>
  <h2>1. Logo</h2>
  ${logoSection}
  <h3>Usage Rules</h3>
  <div class="usage-rules">
    <div class="rule"><strong>Minimum Size:</strong> ${logoUsage.minSize}</div>
    <div class="rule"><strong>Clear Space:</strong> ${logoUsage.clearSpace}</div>
  </div>
  <h3>Don'ts</h3>
  <ul class="donts-list">
    ${dontsHtml}
  </ul>
</section>

<section>
  <h2>2. Color Palette</h2>
  <h3>Brand Colors</h3>
  <div class="swatches">
    <div class="swatch" style="background:${primary}"><span class="swatch-label" style="color:#fff">${palette.primary.name}<br>${primary}</span></div>
    <div class="swatch" style="background:${secondary}"><span class="swatch-label">${palette.secondary.name}<br>${secondary}</span></div>
    <div class="swatch" style="background:${accent}"><span class="swatch-label" style="color:#fff">${palette.accent.name}<br>${accent}</span></div>
  </div>
  <h3>Neutral Scale</h3>
  <div class="swatches">${neutralSwatches}</div>
  <h3>Semantic Colors</h3>
  <div class="swatches">${semanticSwatches}</div>
</section>

<section>
  <h2>3. Typography</h2>
  <h3>Heading — ${typography.heading.fontFamily}</h3>
  <div class="type-sample" style="font-family:${typography.heading.fontFamily},system-ui,sans-serif; font-size:1.75rem; font-weight:700;">
    The quick brown fox jumps over the lazy dog
  </div>
  <h3>Body — ${typography.body.fontFamily}</h3>
  <div class="type-sample" style="font-family:${typography.body.fontFamily},system-ui,sans-serif;">
    The quick brown fox jumps over the lazy dog. Pack my box with five dozen liquor jugs.
  </div>
  <h3>Caption — ${typography.caption.fontFamily}</h3>
  <div class="type-sample" style="font-family:${typography.caption.fontFamily},system-ui,sans-serif; font-size:0.85rem; color:${neutralMuted};">
    The quick brown fox jumps over the lazy dog
  </div>
  <h3>Type Scale</h3>
  ${typeScaleHtml}
</section>

<section>
  <h2>4. Spacing &amp; Border Radius</h2>
  <h3>Spacing Scale (base unit: ${spacing.unit})</h3>
  <div class="spacing-items">${spacingHtml}</div>
  <h3>Border Radius</h3>
  <div class="radius-items">${borderRadiusHtml}</div>
</section>

</div>
</body>
</html>`;
}

export function generateBrandGuideMarkdown(
  projectName: string,
  brandKit: BrandKitOutput,
): string {
  const { palette, typography, spacing, borderRadius } = brandKit;

  const colorRows = [
    `| Primary | ${palette.primary.name} | \`${palette.primary.hex}\` |`,
    `| Secondary | ${palette.secondary.name} | \`${palette.secondary.hex}\` |`,
    `| Accent | ${palette.accent.name} | \`${palette.accent.hex}\` |`,
    `| Success | — | \`${palette.success}\` |`,
    `| Warning | — | \`${palette.warning}\` |`,
    `| Error | — | \`${palette.error}\` |`,
    `| Info | — | \`${palette.info}\` |`,
  ].join('\n');

  const neutralRows = Object.entries(palette.neutral)
    .map(([key, hex]) => `| ${key} | \`${hex}\` |`)
    .join('\n');

  const typeRows = [
    `| Heading | ${typography.heading.fontFamily} | ${typography.heading.weights.join(', ')} |`,
    `| Body | ${typography.body.fontFamily} | ${typography.body.weights.join(', ')} |`,
    `| Caption | ${typography.caption.fontFamily} | ${typography.caption.weights.join(', ')} |`,
  ].join('\n');

  const scaleRows = Object.entries(typography.scale)
    .map(([name, size]) => `| ${name} | ${size} |`)
    .join('\n');

  const spacingValues = spacing.scale.map((s) => `\`${s}${spacing.unit}\``).join(', ');

  const radiusRows = Object.entries(borderRadius)
    .map(([name, val]) => `| ${name} | ${val} |`)
    .join('\n');

  return `# ${projectName} — Brand Guidelines

## Color Palette

| Role | Name | Hex |
|------|------|-----|
${colorRows}

### Neutral Scale

| Shade | Hex |
|-------|-----|
${neutralRows}

## Typography

| Role | Font Family | Weights |
|------|-------------|---------|
${typeRows}

### Type Scale

| Name | Size |
|------|------|
${scaleRows}

## Spacing

Base unit: **${spacing.unit}**

Values: ${spacingValues}

## Border Radius

| Name | Value |
|------|-------|
${radiusRows}
`;
}

export async function saveBrandGuide(
  workspacePath: string,
  designId: string,
  projectName: string,
  brandKit: BrandKitOutput,
  logoSvg?: string,
): Promise<string[]> {
  const designDir = path.join(workspacePath, '.numex', 'designs', designId);
  await fs.mkdir(designDir, { recursive: true });

  const htmlContent = generateBrandGuideHtml(projectName, brandKit, logoSvg);
  const mdContent = generateBrandGuideMarkdown(projectName, brandKit);

  const htmlFile = 'brand-guide.html';
  const mdFile = 'brand-guide.md';

  await fs.writeFile(path.join(designDir, htmlFile), htmlContent, 'utf-8');
  await fs.writeFile(path.join(designDir, mdFile), mdContent, 'utf-8');

  logger.info('Brand guide saved', { designId, files: [htmlFile, mdFile] });

  return [htmlFile, mdFile];
}
