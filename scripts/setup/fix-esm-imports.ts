#!/usr/bin/env tsx
/**
 * Fix ESM imports - Add .js extensions to all relative imports
 */

import { readFileSync, writeFileSync } from 'fs';
import { glob } from 'glob';
import { dirname, resolve, extname } from 'path';

function fixImportsInFile(filePath: string): boolean {
  let content = readFileSync(filePath, 'utf8');
  let modified = false;
  const originalContent = content;

  // Pattern 1: from './something' or from '../something' (but not already .js/.mjs/.cjs)
  const importPattern1 = /from\s+['"](\.\.?\/[^'"]+?)(?<!\.js)(?<!\.mjs)(?<!\.cjs)(?<!\.json)['"]/g;
  
  content = content.replace(importPattern1, (match, importPath) => {
    // Skip if it's a directory import ending with /
    if (importPath.endsWith('/')) {
      return match;
    }
    
    // Skip if it's an index file (will be handled separately)
    if (importPath.endsWith('/index')) {
      return match.replace(importPath, importPath + '.js');
    }
    
    // Check if corresponding .ts file exists
    const dir = dirname(filePath);
    const fullPath = resolve(dir, importPath);
    
    // Try to find the source file
    const possibleExtensions = ['.ts', '.tsx', '.js', '.jsx'];
    const found = possibleExtensions.some(ext => {
      try {
        require.resolve(fullPath + ext);
        return true;
      } catch {
        return false;
      }
    });
    
    if (found || importPath.includes('/')) {
      modified = true;
      return match.replace(importPath, importPath + '.js');
    }
    
    return match;
  });

  // Pattern 2: import('./something') dynamic imports
  const importPattern2 = /import\s*\(\s*['"](\.\.?\/[^'"]+?)(?<!\.js)(?<!\.mjs)(?<!\.cjs)(?<!\.json)['"]\s*\)/g;
  
  content = content.replace(importPattern2, (match, importPath) => {
    if (!importPath.endsWith('/') && !importPath.endsWith('.js')) {
      modified = true;
      return match.replace(importPath, importPath + '.js');
    }
    return match;
  });

  if (modified && content !== originalContent) {
    writeFileSync(filePath, content, 'utf8');
    return true;
  }
  
  return false;
}

async function main() {
  const files = await glob('src/**/*.ts', {
    ignore: ['**/*.test.ts', '**/__tests__/**', '**/*.spec.ts']
  });

  let fixed = 0;
  const errors: string[] = [];

  for (const file of files) {
    try {
      if (fixImportsInFile(file)) {
        fixed++;
        console.log(`✅ Fixed: ${file}`);
      }
    } catch (error: any) {
      errors.push(`${file}: ${error.message}`);
    }
  }

  console.log(`\n📊 Summary:`);
  console.log(`   Fixed: ${fixed} files`);
  if (errors.length > 0) {
    console.log(`   Errors: ${errors.length}`);
    errors.forEach(e => console.log(`   - ${e}`));
  }
}

main().catch(console.error);
