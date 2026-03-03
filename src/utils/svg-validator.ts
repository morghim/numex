/**
 * SVG Validator: extract, validate, and sanitize SVG from LLM text responses.
 * Used by the AI-powered design generators to ensure output is well-formed.
 */

export interface SvgValidationResult {
  valid: boolean;
  svg: string;
  errors: string[];
}

const DANGEROUS_TAGS = ['script', 'foreignObject', 'iframe', 'embed', 'object'];
const DANGEROUS_ATTRS = ['onload', 'onerror', 'onclick', 'onmouseover', 'onfocus', 'onblur'];

/**
 * Extract SVG content from an LLM response that may contain markdown, explanation text, etc.
 * Looks for ```svg or ```xml fenced blocks first, then falls back to raw <svg>...</svg>.
 */
export function extractSvgFromResponse(response: string): string | null {
  // Try fenced code blocks first: ```svg ... ``` or ```xml ... ```
  const fencedPattern = /```(?:svg|xml)\s*\n([\s\S]*?)```/i;
  const fencedMatch = response.match(fencedPattern);
  if (fencedMatch?.[1]) {
    const inner = fencedMatch[1].trim();
    if (inner.includes('<svg')) return inner;
  }

  // Try any fenced block containing SVG
  const anyFencedPattern = /```[a-z]*\s*\n([\s\S]*?)```/gi;
  let m: RegExpExecArray | null;
  while ((m = anyFencedPattern.exec(response)) !== null) {
    const inner = m[1].trim();
    if (inner.includes('<svg')) return inner;
  }

  // Fall back to raw <svg>...</svg> (possibly with <?xml ...?> preamble)
  const rawPattern = /((?:<\?xml[^?]*\?>\s*)?<svg[\s\S]*?<\/svg>)/i;
  const rawMatch = response.match(rawPattern);
  if (rawMatch?.[1]) return rawMatch[1].trim();

  return null;
}

/**
 * Validate an SVG string for well-formedness and required attributes.
 */
export function validateSvg(svg: string): SvgValidationResult {
  const errors: string[] = [];

  if (!svg || !svg.trim()) {
    return { valid: false, svg: '', errors: ['Empty SVG content'] };
  }

  // Must contain opening <svg tag
  if (!/<svg[\s>]/i.test(svg)) {
    errors.push('Missing <svg> root element');
  }

  // Must have matching closing tag
  if (!/<\/svg\s*>/i.test(svg)) {
    errors.push('Missing </svg> closing tag');
  }

  // Should have xmlns
  if (!svg.includes('xmlns=')) {
    errors.push('Missing xmlns attribute (will be auto-added)');
  }

  // Should have viewBox or width/height
  const hasViewBox = /viewBox\s*=/i.test(svg);
  const hasWidth = /\bwidth\s*=/i.test(svg);
  const hasHeight = /\bheight\s*=/i.test(svg);
  if (!hasViewBox && !(hasWidth && hasHeight)) {
    errors.push('Missing viewBox or width/height attributes');
  }

  // Check for balanced angle brackets (basic well-formedness)
  const openTags = (svg.match(/<[a-zA-Z]/g) || []).length;
  const closeTags = (svg.match(/<\/[a-zA-Z]/g) || []).length;
  const selfClosing = (svg.match(/\/>/g) || []).length;
  if (openTags !== closeTags + selfClosing) {
    errors.push(`Potentially unbalanced tags: ${openTags} opening, ${closeTags} closing, ${selfClosing} self-closing`);
  }

  const hasBlockingErrors = errors.some(
    (e) => e.includes('Missing <svg>') || e.includes('Missing </svg>')
  );

  return {
    valid: !hasBlockingErrors,
    svg: svg.trim(),
    errors,
  };
}

/**
 * Remove dangerous elements and attributes from SVG (XSS prevention).
 */
export function sanitizeSvg(svg: string): string {
  let cleaned = svg;

  for (const tag of DANGEROUS_TAGS) {
    const openClose = new RegExp(`<${tag}[\\s\\S]*?<\\/${tag}>`, 'gi');
    cleaned = cleaned.replace(openClose, '');
    const selfClose = new RegExp(`<${tag}[^>]*/?>`, 'gi');
    cleaned = cleaned.replace(selfClose, '');
  }

  for (const attr of DANGEROUS_ATTRS) {
    const attrPattern = new RegExp(`\\s${attr}\\s*=\\s*"[^"]*"`, 'gi');
    cleaned = cleaned.replace(attrPattern, '');
    const attrPatternSingle = new RegExp(`\\s${attr}\\s*=\\s*'[^']*'`, 'gi');
    cleaned = cleaned.replace(attrPatternSingle, '');
  }

  // Remove xlink:href to external URLs (keep internal #id references)
  cleaned = cleaned.replace(/xlink:href\s*=\s*"https?:\/\/[^"]*"/gi, '');
  cleaned = cleaned.replace(/href\s*=\s*"https?:\/\/[^"]*"/gi, '');

  return cleaned;
}

/**
 * Ensure the <svg> element has xmlns if missing.
 */
export function ensureXmlns(svg: string): string {
  if (svg.includes('xmlns=')) return svg;
  return svg.replace(/<svg(\s)/, '<svg xmlns="http://www.w3.org/2000/svg"$1');
}

/**
 * Full pipeline: extract SVG from LLM response, validate, sanitize, and return.
 * Throws if no valid SVG can be extracted.
 */
export function processAgentSvgResponse(response: string): string {
  const raw = extractSvgFromResponse(response);
  if (!raw) {
    throw new Error('No SVG content found in agent response');
  }

  const validation = validateSvg(raw);
  if (!validation.valid) {
    throw new Error(`Invalid SVG: ${validation.errors.join('; ')}`);
  }

  let svg = sanitizeSvg(validation.svg);
  svg = ensureXmlns(svg);

  return svg;
}
