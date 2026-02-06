/**
 * Verification Script
 * Checks that all redesigned components and API are working correctly
 */

import { readFileSync, existsSync } from 'fs';
import { join } from 'path';

const errors: string[] = [];
const warnings: string[] = [];

function checkFileExists(filePath: string, description: string): boolean {
  if (!existsSync(filePath)) {
    errors.push(`❌ Missing: ${description} (${filePath})`);
    return false;
  }
  return true;
}

function checkFileContent(filePath: string, patterns: RegExp[], description: string): void {
  if (!existsSync(filePath)) {
    errors.push(`❌ Cannot check: ${description} - file not found`);
    return;
  }

  const content = readFileSync(filePath, 'utf-8');
  patterns.forEach((pattern) => {
    if (!pattern.test(content)) {
      warnings.push(`⚠️  ${description}: Pattern not found - ${pattern}`);
    }
  });
}

console.log('🔍 Verifying UI & API Redesign...\n');

// Frontend Components
console.log('📦 Checking Frontend Components...');
const frontendComponents = [
  { path: 'frontend/src/components/ui/Button.tsx', desc: 'Button component' },
  { path: 'frontend/src/components/ui/Input.tsx', desc: 'Input component' },
  { path: 'frontend/src/components/ui/Modal.tsx', desc: 'Modal component' },
  { path: 'frontend/src/components/ui/Alert.tsx', desc: 'Alert component' },
  { path: 'frontend/src/components/ui/LoadingSpinner.tsx', desc: 'LoadingSpinner component' },
  { path: 'frontend/src/components/ui/ErrorBoundary.tsx', desc: 'ErrorBoundary component' },
  { path: 'frontend/src/components/ui/index.ts', desc: 'UI components index' },
];

frontendComponents.forEach(({ path, desc }) => {
  checkFileExists(join(process.cwd(), path), desc);
});

// Frontend Hooks
console.log('🪝 Checking Frontend Hooks...');
const frontendHooks = [
  { path: 'frontend/src/hooks/useAuth.ts', desc: 'useAuth hook' },
  { path: 'frontend/src/hooks/useProjects.ts', desc: 'useProjects hook' },
  { path: 'frontend/src/hooks/useAgents.ts', desc: 'useAgents hook' },
  { path: 'frontend/src/hooks/useWorkflows.ts', desc: 'useWorkflows hook' },
  { path: 'frontend/src/hooks/index.ts', desc: 'Hooks index' },
];

frontendHooks.forEach(({ path, desc }) => {
  checkFileExists(join(process.cwd(), path), desc);
});

// Frontend Lib
console.log('📚 Checking Frontend Lib...');
const frontendLib = [
  { path: 'frontend/src/lib/api-client.ts', desc: 'API client' },
  { path: 'frontend/src/lib/constants.ts', desc: 'Constants' },
  { path: 'frontend/src/lib/utils.ts', desc: 'Utils' },
  { path: 'frontend/src/types/api.ts', desc: 'API types' },
];

frontendLib.forEach(({ path, desc }) => {
  checkFileExists(join(process.cwd(), path), desc);
});

// Frontend Pages
console.log('📄 Checking Frontend Pages...');
const frontendPages = [
  { path: 'frontend/src/pages/Login.tsx', desc: 'Login page' },
  { path: 'frontend/src/pages/Dashboard.tsx', desc: 'Dashboard page' },
  { path: 'frontend/src/pages/Projects.tsx', desc: 'Projects page' },
  { path: 'frontend/src/pages/Agents.tsx', desc: 'Agents page' },
  { path: 'frontend/src/pages/Workflows.tsx', desc: 'Workflows page' },
  { path: 'frontend/src/pages/Settings.tsx', desc: 'Settings page' },
];

frontendPages.forEach(({ path, desc }) => {
  checkFileExists(join(process.cwd(), path), desc);
});

// Backend API
console.log('🔧 Checking Backend API...');
const backendAPI = [
  { path: 'src/api/middleware/error-handler.middleware.ts', desc: 'Error handler middleware' },
  { path: 'src/api/middleware/validation.middleware.ts', desc: 'Validation middleware' },
  { path: 'src/api/schemas/auth.schemas.ts', desc: 'Auth schemas' },
  { path: 'src/api/schemas/project.schemas.ts', desc: 'Project schemas' },
];

backendAPI.forEach(({ path, desc }) => {
  checkFileExists(join(process.cwd(), path), desc);
});

// Check App.tsx uses ErrorBoundary
console.log('🔍 Checking App.tsx...');
const appPath = join(process.cwd(), 'frontend/src/App.tsx');
if (existsSync(appPath)) {
  const appContent = readFileSync(appPath, 'utf-8');
  if (!appContent.includes('ErrorBoundary')) {
    warnings.push('⚠️  App.tsx might not use ErrorBoundary');
  }
  if (!appContent.includes('useAuth')) {
    warnings.push('⚠️  App.tsx might not use useAuth hook');
  }
}

// Check API server uses error handler
console.log('🔍 Checking API Server...');
const serverPath = join(process.cwd(), 'src/api/server.ts');
if (existsSync(serverPath)) {
  const serverContent = readFileSync(serverPath, 'utf-8');
  if (!serverContent.includes('errorHandler')) {
    errors.push('❌ API server does not use error handler');
  }
  if (!serverContent.includes('trust proxy')) {
    warnings.push('⚠️  API server might not have trust proxy set');
  }
}

// Summary
console.log('\n📊 Verification Summary:\n');

if (errors.length === 0 && warnings.length === 0) {
  console.log('✅ All checks passed! Everything looks good.');
  process.exit(0);
} else {
  if (errors.length > 0) {
    console.log('❌ Errors found:');
    errors.forEach((error) => console.log(`   ${error}`));
  }
  if (warnings.length > 0) {
    console.log('\n⚠️  Warnings:');
    warnings.forEach((warning) => console.log(`   ${warning}`));
  }
  process.exit(errors.length > 0 ? 1 : 0);
}
