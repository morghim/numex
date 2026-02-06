# PR Changed Files Fix / إصلاح ملفات PR المتغيرة

## Problem / المشكلة

PR #177 shows empty file names in the "Changed Files" section:
```
### Changed Files:
- 
- 
- 
- 
- 
- 
- 
```

But the PR actually has 7 files changed:
- `.cursor/plans/cursor_rules_enhancement_plan.md`
- `.cursor/rules/CHANGELOG.md`
- `.cursor/rules/IMPROVEMENTS.md`
- `.cursor/rules/IMPROVEMENTS_APPLIED.md`
- `.cursor/rules/agentsrules.mdc`
- `.cursor/rules/genral.mdc`
- `.cursor/rules/medusajs.mdc`

## Root Cause / السبب الجذري

The `getChangedFiles()` function was using `awk '{print $2}'` which doesn't handle:
- Files with spaces in names
- Renamed files
- Complex git status output

## Fix Applied / الإصلاح المطبق

### 1. Improved File Parsing / تحسين تحليل الملفات

**Before:**
```typescript
const cmd = `cd ${workspacePath} && git status --porcelain | awk '{print $2}'`;
```

**After:**
```typescript
// Properly parse git status --porcelain output
// Handle: regular changes, renames, files with spaces
const lines = result.stdout.trim().split('\n');
for (const line of lines) {
  // Handle rename: "R  old -> new"
  // Handle regular: "XY filename"
  // Extract filename correctly
}
```

### 2. Better Error Handling / معالجة أخطاء أفضل

- Added logging for debugging
- Better fallback to `git diff --name-only`
- Filter empty strings and duplicates

### 3. Improved PR Body Generation / تحسين إنشاء PR Body

**Before:**
```typescript
const filesList = changedFiles.length > 0 
  ? `\n\n### Changed Files:\n${changedFiles.map(f => `- \`${f}\``).join('\n')}`
  : '';
```

**After:**
```typescript
// Filter out empty strings
const validFiles = changedFiles.filter(f => f && f.trim().length > 0);
const filesList = validFiles.length > 0 
  ? `\n\n### Changed Files (${validFiles.length}):\n${validFiles.map(f => `- \`${f.trim()}\``).join('\n')}`
  : '\n\n### Changed Files:\n*No file changes detected.*';
```

## Testing / الاختبار

After fix, new PRs should show:
```
### Changed Files (7):
- `.cursor/plans/cursor_rules_enhancement_plan.md`
- `.cursor/rules/CHANGELOG.md`
- `.cursor/rules/IMPROVEMENTS.md`
- `.cursor/rules/IMPROVEMENTS_APPLIED.md`
- `.cursor/rules/agentsrules.mdc`
- `.cursor/rules/genral.mdc`
- `.cursor/rules/medusajs.mdc`
```

## For Existing PR #177 / لـ PR الموجود #177

To fix the existing PR, you can:
1. Edit the PR description manually
2. Or wait for the next PR to be created with the fix

## Summary / الملخص

- ✅ **Fixed:** File parsing in `getChangedFiles()`
- ✅ **Fixed:** PR body generation
- ✅ **Added:** Better error handling and logging
- ✅ **Result:** Changed files will now show correctly in PR descriptions
