# Workspace Protection / حماية Workspace

## Problem / المشكلة

The agent CLI was starting to edit files in the original repository directory instead of creating and using a snapshot workspace.

كان agent CLI يبدأ في تعديل الملفات في مجلد المستودع الأصلي بدلاً من إنشاء واستخدام snapshot workspace.

## Solution / الحل

### Flow Changed / التدفق المعدل

**Before / قبل:**
```
1. Spawn agent in original repo → Agent starts editing original repo ❌
2. Get session ID
3. Create snapshot (too late!)
```

**After / بعد:**
```
1. Create snapshot workspace FIRST ✅
2. Spawn agent in snapshot workspace ✅
3. Get session ID
4. Rename snapshot with session ID
```

### Implementation / التنفيذ

#### 1. Create Snapshot First
```typescript
// Create snapshot BEFORE spawning agent
const tempSnapshotPath = await workspaceSnapshot.createTempSnapshot(repo, issueNum);
```

#### 2. Spawn Agent in Snapshot
```typescript
// Agent runs in snapshot, NOT original repo
const { sessionId } = await agentService.spawnAgent(prompt, tempSnapshotPath, {
  // cwd is set to tempSnapshotPath
  // PWD environment variable is set to tempSnapshotPath
});
```

#### 3. Safety Checks / فحوصات الأمان

- **Path verification**: Ensures snapshot path ≠ original workspace path
- **Working directory**: Agent's `cwd` is explicitly set to snapshot
- **Environment variable**: `PWD` is set to snapshot path
- **Permissions**: Set automatically on snapshot workspace

### Key Code Changes / التغييرات الرئيسية في الكود

#### `src/webhook-server.ts`
```typescript
// Create snapshot FIRST
const tempSnapshotPath = await workspaceSnapshot.createTempSnapshot(repo, issueNum);

// Verify paths are different
if (tempSnapshotPath === config.workspacePath) {
  throw new Error('CRITICAL: Snapshot equals original workspace!');
}

// Spawn agent in snapshot
await agentService.spawnAgent(prompt, tempSnapshotPath, { ... });
```

#### `src/services/agent.ts`
```typescript
const child = spawn(agentCmd, args, {
  cwd: workspacePath, // Snapshot workspace, not original
  env: {
    ...process.env,
    PWD: workspacePath, // Explicitly set PWD
  },
});
```

## Protection Mechanisms / آليات الحماية

### 1. Path Verification
- Checks that snapshot path ≠ original workspace path
- Throws error if they're the same (prevents accidental modification)

### 2. Working Directory
- Agent's `cwd` is set to snapshot path
- All file operations happen in snapshot

### 3. Environment Variables
- `PWD` is explicitly set to snapshot path
- Ensures agent CLI knows it's in snapshot

### 4. Permissions
- Permissions set automatically on snapshot
- Original workspace permissions never changed

## Verification / التحقق

### Check Agent is in Snapshot

1. **Logs show snapshot path**:
   ```
   📸 Temporary snapshot created: /path/to/workspace-snapshots/...
   🔐 Agent process will run in: /path/to/workspace-snapshots/...
   ```

2. **Verify snapshot exists**:
   ```bash
   ls -la workspace-snapshots/
   ```

3. **Check original repo is untouched**:
   ```bash
   cd /home/github/numrh-platform
   git status  # Should show no changes
   ```

## Testing / الاختبار

To verify the fix works:

1. Open a new issue on GitHub
2. Check logs - should show snapshot creation BEFORE agent spawn
3. Verify snapshot directory is created
4. Check original repo has no changes

## Summary / الملخص

✅ **Snapshot created FIRST** - Before agent spawns
✅ **Agent runs in snapshot** - cwd and PWD set to snapshot
✅ **Original repo protected** - Never touched by agent
✅ **Safety checks** - Path verification prevents accidents

The agent CLI now **always** runs in snapshot workspace, never in the original repo directory.
