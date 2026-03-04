export type AnimationType = 'fade-in' | 'draw-path' | 'bounce' | 'rotate' | 'pulse' | 'scale-in';

export interface AnimationOptions {
  type: AnimationType;
  duration?: number;
  delay?: number;
  repeat?: 'once' | 'infinite';
}

function buildKeyframes(type: AnimationType): string {
  switch (type) {
    case 'fade-in':
      return `@keyframes numex-anim {
  from { opacity: 0; }
  to { opacity: 1; }
}`;
    case 'draw-path':
      return `@keyframes numex-anim {
  from { stroke-dashoffset: 1000; }
  to { stroke-dashoffset: 0; }
}`;
    case 'bounce':
      return `@keyframes numex-anim {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-10%); }
}`;
    case 'rotate':
      return `@keyframes numex-anim {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}`;
    case 'pulse':
      return `@keyframes numex-anim {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.1); }
}`;
    case 'scale-in':
      return `@keyframes numex-anim {
  from { transform: scale(0); }
  to { transform: scale(1); }
}`;
  }
}

function buildExtraAttrs(type: AnimationType): string {
  if (type === 'draw-path') {
    return 'stroke-dasharray="1000" stroke-dashoffset="1000"';
  }
  return '';
}

export function addAnimationToSvg(svg: string, options: AnimationOptions): string {
  const duration = options.duration ?? 1;
  const delay = options.delay ?? 0;
  const iterationCount = options.repeat === 'infinite' ? 'infinite' : '1';

  const keyframes = buildKeyframes(options.type);
  const transformOrigin = (options.type === 'rotate' || options.type === 'pulse' || options.type === 'scale-in')
    ? 'transform-origin: center center;'
    : '';

  const fillMode = options.repeat === 'infinite' ? '' : 'animation-fill-mode: forwards;';

  const styleBlock = `<style>
${keyframes}
svg > * {
  animation: numex-anim ${duration}s ease ${delay}s ${iterationCount};
  ${transformOrigin}
  ${fillMode}
}
</style>`;

  let result = svg;

  if (options.type === 'draw-path') {
    const extra = buildExtraAttrs(options.type);
    result = result.replace(
      /(<(?:path|line|polyline|polygon|circle|ellipse|rect)\b)([^>]*)(\/?>)/gi,
      `$1 ${extra}$2$3`
    );
  }

  const svgOpenMatch = result.match(/<svg[^>]*>/i);
  if (svgOpenMatch) {
    const insertPos = svgOpenMatch.index! + svgOpenMatch[0].length;
    result = result.slice(0, insertPos) + '\n' + styleBlock + '\n' + result.slice(insertPos);
  }

  return result;
}

export function wrapSvgInHtmlPreview(svg: string, title?: string): string {
  const pageTitle = title ?? 'SVG Preview';
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${pageTitle}</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #1a1a2e;
      font-family: system-ui, sans-serif;
      color: #e0e0e0;
    }
    .preview-container {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 1rem;
      padding: 2rem;
    }
    .preview-container h1 {
      font-size: 1.25rem;
      font-weight: 500;
      opacity: 0.8;
    }
    .svg-wrapper {
      background: #ffffff;
      border-radius: 12px;
      padding: 2rem;
      box-shadow: 0 4px 24px rgba(0, 0, 0, 0.3);
    }
  </style>
</head>
<body>
  <div class="preview-container">
    <h1>${pageTitle}</h1>
    <div class="svg-wrapper">
      ${svg}
    </div>
  </div>
</body>
</html>`;
}
