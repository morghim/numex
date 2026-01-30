#!/usr/bin/env node
/**
 * Replace console.log/error/warn/info/debug with logger in src/
 * Adds logger import if missing. Skips: logger.ts, cli/utils/output.ts, *.md, __tests__
 */
const fs = require('fs');
const path = require('path');

const srcDir = path.join(__dirname, '..', 'src');
const skipFiles = new Set([
  path.join(srcDir, 'utils', 'logger.ts'),
  path.join(srcDir, 'cli', 'utils', 'output.ts'),
]);
const skipDirs = ['__tests__', 'node_modules'];

function relativeLoggerImport(filePath) {
  const rel = path.relative(path.dirname(filePath), path.join(srcDir, 'utils'));
  const normalized = rel.split(path.sep).join('/');
  return (normalized || '.') + '/logger.js';
}

function processFile(filePath) {
  if (!filePath.endsWith('.ts') || filePath.endsWith('.d.ts')) return;
  if (skipFiles.has(filePath)) return;
  if (filePath.includes('__tests__') || filePath.includes('.test.') || filePath.includes('.spec.')) return;

  let content = fs.readFileSync(filePath, 'utf8');
  const hasConsole = /console\.(log|error|warn|info|debug)\s*\(/.test(content);
  if (!hasConsole) return;

  const hasLogger = /from\s+['\"].*logger\.js['\"]/.test(content);
  if (!hasLogger) {
    // Find last import line and add after it
    const importMatch = content.match(/\nimport\s+.+from\s+['\"][^'\"]+['\"]\s*;?\s*\n/g);
    let insertPos = content.indexOf('\n\n');
    if (importMatch && importMatch.length > 0) {
      const lastImport = importMatch[importMatch.length - 1];
      insertPos = content.lastIndexOf(lastImport) + lastImport.length;
    }
    const loggerImport = `import { logger } from '${relativeLoggerImport(filePath).replace(/\\/g, '/')}';\n`;
    content = content.slice(0, insertPos) + loggerImport + content.slice(insertPos);
  }

  content = content.replace(/console\.log\s*\(/g, 'logger.info(');
  content = content.replace(/console\.info\s*\(/g, 'logger.info(');
  content = content.replace(/console\.debug\s*\(/g, 'logger.debug(');
  content = content.replace(/console\.error\s*\(/g, 'logger.error(');
  content = content.replace(/console\.warn\s*\(/g, 'logger.warn(');

  if (content !== fs.readFileSync(filePath, 'utf8')) {
    fs.writeFileSync(filePath, content);
    console.log('Updated:', path.relative(srcDir, filePath));
  }
}

function walk(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (!skipDirs.includes(e.name)) walk(full);
    } else if (e.isFile()) {
      processFile(full);
    }
  }
}

walk(srcDir);
