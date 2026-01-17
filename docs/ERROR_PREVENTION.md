# Agent Error Prevention System
# نظام منع أخطاء الوكيل

**Date:** 2026-01-15  
**Feature:** Learn from past errors to prevent repetition

---

## Overview / نظرة عامة

### English
The **Error Prevention System** tracks agent errors, learns from them, and provides prevention context to agents before they start tasks. This helps agents avoid repeating the same mistakes.

### Arabic
**نظام منع الأخطاء** يتتبع أخطاء الوكيل، يتعلم منها، ويوفر سياق الوقاية للوكلاء قبل بدء المهام. يساعد الوكلاء على تجنب تكرار نفس الأخطاء.

---

## How It Works / كيف يعمل

### 1. Error Tracking / تتبع الأخطاء

When an agent encounters an error:
1. **Error is captured** in the workflow catch block
2. **Error details are stored** in the knowledge base:
   - Error type (import-error, syntax-error, type-error, etc.)
   - Error message
   - Error context (files, task, agent type)
   - Occurrence count
3. **Similar errors are grouped** (70% similarity threshold)

### 2. Error Prevention Context / سياق منع الأخطاء

Before an agent starts a task:
1. **System retrieves** previous errors for that agent
2. **Filters relevant errors** based on:
   - Files being worked on
   - Task description
   - Error patterns
3. **Builds prevention context** with:
   - Top 5 most frequent errors
   - Error messages and solutions
   - Prevention advice
4. **Adds to agent prompt** automatically

### 3. Error Patterns / أنماط الأخطاء

The system detects common error patterns:
- **import-error**: Import/module issues
- **syntax-error**: Syntax/parse errors
- **type-error**: Type errors
- **permission-error**: Permission/access issues
- **not-found-error**: File/path not found
- **timeout-error**: Timeout issues

---

## Example / مثال

### Before Error Prevention / قبل منع الأخطاء

**Agent Prompt:**
```
Implement user authentication API endpoint.
```

**Agent makes error:**
```
Error: Cannot find module './auth.service'
```

### After Error Prevention / بعد منع الأخطاء

**Agent Prompt:**
```
Implement user authentication API endpoint.

=== ERROR PREVENTION (Learn from Past Mistakes) ===

## Previous Errors to Avoid:

### import-error (occurred 3 times)
**Error:** Cannot find module './auth.service'
**File:** src/api/auth.ts
**Solution:** Verify import paths and module exports; Check package.json dependencies

### type-error (occurred 2 times)
**Error:** Type 'undefined' is not assignable to type 'string'
**File:** src/services/user.service.ts
**Solution:** Add proper type annotations; Check for undefined/null values

IMPORTANT: Review the errors above and avoid repeating them.
```

---

## Error Tracking / تتبع الأخطاء

### Automatic Tracking / التتبع التلقائي

Errors are automatically tracked when:
- Workflow fails in catch block
- Agent execution fails
- Task state update fails
- Any error occurs during agent coordination

### Error Storage / تخزين الأخطاء

Errors are stored in the knowledge base with:
- **Content Type:** `other`
- **Content:**
  - `type: 'error'`
  - `errorType`: Error category
  - `errorMessage`: Full error message
  - `errorContext`: Files, task info, agent type
  - `count`: Occurrence count
  - `firstOccurred`: First occurrence timestamp
  - `lastOccurred`: Last occurrence timestamp

---

## Prevention Context / سياق الوقاية

### How It's Generated / كيف يتم إنشاؤه

1. **Get agent errors:**
   ```typescript
   const errors = await errorTrackingService.getErrorsByAgent(
     workspacePath,
     agentId
   );
   ```

2. **Filter by relevance:**
   - Errors related to files being worked on
   - Recent errors (most frequent first)
   - Top 5 errors

3. **Build context:**
   ```typescript
   const context = await errorTrackingService.getPreventionContext(
     workspacePath,
     agentId,
     {
       files: ['src/api/auth.ts'],
       description: 'Implement authentication'
     }
   );
   ```

### Context Format / تنسيق السياق

```
## Previous Errors to Avoid:

### error-type (occurred N times)
**Error:** Error message
**File:** path/to/file.ts
**Solution:** Prevention advice

### error-type-2 (occurred M times)
**Error:** Another error message
**File:** path/to/file2.ts
**Solution:** More prevention advice
```

---

## Error Types / أنواع الأخطاء

### Automatic Detection / الكشف التلقائي

The system automatically detects error types from error messages:

| Pattern | Error Type | Detection |
|---------|-----------|-----------|
| `import`, `require`, `module` | `import-error` | Import issues |
| `syntax`, `parse`, `unexpected` | `syntax-error` | Syntax errors |
| `type`, `TypeError`, `undefined` | `type-error` | Type errors |
| `permission`, `access`, `denied` | `permission-error` | Permission issues |
| `not found`, `missing`, `does not exist` | `not-found-error` | File/path issues |
| `timeout`, `timed out` | `timeout-error` | Timeout issues |

### Custom Error Types / أنواع أخطاء مخصصة

You can also specify custom error types when tracking:
```typescript
await trackErrorActivity(workspacePath, {
  agentId: 'agent-123',
  taskId: 'task-456',
  errorType: 'custom-error-type',
  errorMessage: 'Custom error message',
  errorContext: { /* ... */ },
});
```

---

## API / واجهة برمجة التطبيقات

### Track Error / تتبع خطأ

```typescript
import { errorTrackingService } from './services/error-tracking.service';

await errorTrackingService.trackError(workspacePath, {
  agentId: 'agent-123',
  taskId: 'task-456',
  errorType: 'import-error',
  errorMessage: 'Cannot find module',
  errorContext: {
    file: 'src/api/auth.ts',
    function: 'authenticate',
  },
  resolution: 'Use absolute import paths',
});
```

### Get Prevention Context / الحصول على سياق الوقاية

```typescript
const context = await errorTrackingService.getPreventionContext(
  workspacePath,
  agentId,
  {
    files: ['src/api/auth.ts'],
    description: 'Implement authentication',
  }
);
```

### Get Agent Errors / الحصول على أخطاء الوكيل

```typescript
const errors = await errorTrackingService.getErrorsByAgent(
  workspacePath,
  agentId,
  'import-error' // Optional: filter by type
);
```

### Get Error Patterns / الحصول على أنماط الأخطاء

```typescript
const patterns = await errorTrackingService.getErrorPatterns(
  workspacePath,
  agentId
);
```

---

## Integration / التكامل

### In Workflows / في سير العمل

Error tracking is automatically integrated into:
- `agentCoordinationWorkflow` - Tracks errors and provides prevention context

### Activities / الأنشطة

Available activities:
- `trackErrorActivity` - Track an error
- `getPreventionContextActivity` - Get prevention context
- `getAgentErrorsActivity` - Get agent errors
- `getErrorPatternsActivity` - Get error patterns

---

## Benefits / الفوائد

### 1. **Reduced Error Repetition** / تقليل تكرار الأخطاء
- Agents learn from past mistakes
- Common errors are prevented proactively
- Error count decreases over time

### 2. **Better Context** / سياق أفضل
- Agents receive relevant error history
- Context is filtered by task files
- Most frequent errors are prioritized

### 3. **Automatic Learning** / التعلم التلقائي
- No manual configuration needed
- Errors are tracked automatically
- Prevention context is generated automatically

### 4. **Pattern Detection** / اكتشاف الأنماط
- Common error patterns are identified
- Prevention advice is generated
- Error types are categorized

---

## Best Practices / أفضل الممارسات

### 1. **Error Resolution** / حل الأخطاء
When an error is resolved, update the error entry:
```typescript
await errorTrackingService.trackError(workspacePath, {
  // ... error details
  resolution: 'Fixed by using absolute import paths',
});
```

### 2. **Error Context** / سياق الخطأ
Provide detailed error context:
```typescript
errorContext: {
  file: 'src/api/auth.ts',
  function: 'authenticate',
  code: 'import { AuthService } from "./auth.service"',
  command: 'npm run build',
}
```

### 3. **Review Error Patterns** / مراجعة أنماط الأخطاء
Periodically review error patterns:
```typescript
const patterns = await errorTrackingService.getErrorPatterns(
  workspacePath,
  agentId
);
```

---

## Monitoring / المراقبة

### Check Agent Errors / فحص أخطاء الوكيل

```typescript
const errors = await errorTrackingService.getErrorsByAgent(
  workspacePath,
  agentId
);

console.log(`Agent has ${errors.length} tracked errors`);
console.log(`Most frequent: ${errors[0]?.errorType} (${errors[0]?.count} times)`);
```

### View Error Patterns / عرض أنماط الأخطاء

```typescript
const patterns = await errorTrackingService.getErrorPatterns(
  workspacePath,
  agentId
);

for (const pattern of patterns) {
  console.log(`${pattern.errorType}: ${pattern.commonCause}`);
  console.log(`Prevention: ${pattern.prevention}`);
}
```

---

## Summary / الملخص

✅ **Automatic error tracking** - Errors are captured automatically  
✅ **Prevention context** - Agents receive error history before tasks  
✅ **Pattern detection** - Common errors are identified  
✅ **Learning system** - Agents improve over time  

**Result:** Agents make fewer repeated errors and learn from past mistakes!

---

**Created:** 2026-01-15  
**Feature:** Agent error prevention and learning system
