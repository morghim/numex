// Script to automatically add .js extensions to relative imports
const fs = require('fs');
const path = require('path');
const glob = require('glob');

function fixImports(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');
  let modified = false;
  
  // Fix relative imports without extensions
  // Match: from './something' or from '../something' but not from './something.js' or node_modules
  const importRegex = /from\s+['"](\.\.?\/[^'"]+)(?<!\.js)(?<!\.mjs)(?<!\.cjs)['"]/g;
  
  content = content.replace(importRegex, (match, importPath) => {
    // Skip if it's a directory import (will be handled by index.js)
    if (importPath.endsWith('/')) {
      return match;
    }
    
    // Check if the file exists (to avoid breaking directory imports)
    const dir = path.dirname(filePath);
    const fullPath = path.resolve(dir, importPath);
    const withJs = fullPath + '.js';
    
    if (fs.existsSync(withJs) || fs.existsSync(fullPath + '.ts')) {
      modified = true;
      return match.replace(importPath, importPath + '.js');
    }
    
    return match;
  });
  
  if (modified) {
    fs.writeFileSync(filePath, content, 'utf8');
    console.log(`Fixed: ${filePath}`);
    return true;
  }
  return false;
}

// Find all TypeScript files
const files = glob.sync('src/**/*.ts', { ignore: ['**/*.test.ts', '**/__tests__/**'] });
let fixed = 0;

files.forEach(file => {
  if (fixImports(file)) {
    fixed++;
  }
});

console.log(`\nFixed ${fixed} files`);
