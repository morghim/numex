# Snapshot Flow Verification / التحقق من تدفق Snapshot

## Current Flow / التدفق الحالي

### When Issue is Opened / عند فتح Issue:

```
1. ✅ createTempSnapshot() is called FIRST
   └─> Copies entire repo to snapshot directory
   └─> Sets permissions
   └─> Verifies files were copied

2. ✅ Agent spawned with --workspace flag pointing to snapshot
   └─> agent --workspace "/path/to/snapshot" --print ...
   └─> cwd set to snapshot path
   └─> PWD environment variable set to snapshot

3. ✅ Session ID captured
   └─> Snapshot renamed with session ID
   └─> Session saved with snapshot path
```

## Verification Steps / خطوات التحقق

### 1. Check Snapshot Creation
```bash
# Should see snapshot directory created
ls -la workspace-snapshots/
```

### 2. Check Logs
Look for these log messages:
```
📸 Creating snapshot workspace BEFORE spawning agent...
📸 Copying from: /home/github/numrh-platform
📋 Step 1: Copying repository files...
✅ Repository files copied
📋 Step 2: Copying .git directory...
✅ .git directory copied
✅ Snapshot copy verified: X items copied
✅ Temporary snapshot created: /path/to/snapshot
```

### 3. Verify Agent Command
Should see:
```
🔐 Using --workspace flag: /path/to/snapshot
agent --workspace "/path/to/snapshot" --print ...
```

## Troubleshooting / استكشاف الأخطاء

### Snapshot Not Created

If snapshot is not being created:

1. **Check workspace path exists**:
   ```bash
   ls -la /home/github/numrh-platform
   ```

2. **Check rsync command**:
   ```bash
   rsync -a --exclude='.git' "/home/github/numrh-platform/" "/tmp/test-snapshot/"
   ```

3. **Check permissions**:
   ```bash
   ls -ld workspace-snapshots/
   ```

### Agent Still Using Original Repo

If agent is still editing original repo:

1. **Verify --workspace flag is used**:
   Check logs for: `🔐 Using --workspace flag:`

2. **Check agent command**:
   Should include `--workspace "/path/to/snapshot"`

3. **Verify snapshot path**:
   Should NOT equal original workspace path

## Code Flow / تدفق الكود

### `handleIssueOpened()` function:

```typescript
// Step 1: Create snapshot FIRST
const tempSnapshotPath = await workspaceSnapshot.createTempSnapshot(repo, issueNum);

// Step 2: Verify snapshot exists and has files
const files = await fs.readdir(tempSnapshotPath);
if (files.length === 0) {
  throw new Error('CRITICAL: Snapshot is empty!');
}

// Step 3: Spawn agent in snapshot
await agentService.spawnAgent(prompt, tempSnapshotPath, {
  // Agent uses --workspace flag pointing to snapshot
});
```

### `createTempSnapshot()` function:

```typescript
// 1. Create snapshot directory
await fs.mkdir(snapshotPath, { recursive: true });

// 2. Copy repository files
rsync -a --exclude='.git' "${workspacePath}/" "${snapshotPath}/"

// 3. Copy .git directory
cp -r "${workspacePath}/.git" "${snapshotPath}/.git"

// 4. Verify files copied
const files = await fs.readdir(snapshotPath);
if (files.length === 0) {
  throw new Error('CRITICAL: Snapshot copy failed!');
}

// 5. Set permissions
await workspacePermissions.setWorkspacePermissions(snapshotPath);
```

## Expected Behavior / السلوك المتوقع

✅ **Snapshot created BEFORE agent spawns**
✅ **Agent uses --workspace flag with snapshot path**
✅ **Agent's cwd is snapshot path**
✅ **Original repo never touched**

## Summary / الملخص

The code ensures:
1. Snapshot is created FIRST (before agent)
2. Repository is fully copied to snapshot
3. Agent is explicitly told to use snapshot via `--workspace` flag
4. Multiple verification steps ensure snapshot exists

If snapshot is not being created, check:
- Workspace path exists
- Permissions on snapshots directory
- rsync command works
- Logs show copy operations
