# Workspace Permissions / صلاحيات Workspace

## Overview / نظرة عامة

The agent CLI needs proper permissions on workspace directories to read and write files. This document explains how permissions are managed for snapshot workspaces.

يحتاج agent CLI إلى صلاحيات مناسبة على مجلدات workspace لقراءة وكتابة الملفات. يشرح هذا المستند كيفية إدارة الصلاحيات لـ snapshot workspaces.

## Permission Strategy / استراتيجية الصلاحيات

### 1. Snapshot Workspace Permissions / صلاحيات Snapshot Workspace

When a snapshot workspace is created, permissions are automatically set:

عند إنشاء snapshot workspace، يتم تعيين الصلاحيات تلقائياً:

- **Directories**: `755` (rwxr-xr-x) - Owner has full access, others read+execute
- **Files**: `644` (rw-r--r--) - Owner has read+write, others read-only
- **Executable files**: `+x` - Scripts and executables get execute permission
- **.git directory**: `755` - Full access for git operations

### 2. Ownership / الملكية

- Snapshot workspaces are owned by the user running the webhook server
- Default: `github:github` (or current `$USER`)
- This ensures the agent process (running as same user) has full access

### 3. Original Workspace / Workspace الأصلي

- **Original workspace is NOT modified**
- Permissions remain as they were
- Agent only works in snapshot workspaces

## Implementation / التنفيذ

### WorkspacePermissionsService

Located in `src/services/workspace-permissions.ts`:

```typescript
// Set permissions on snapshot workspace
await workspacePermissions.setWorkspacePermissions(snapshotPath);

// Verify permissions
const hasPermissions = await workspacePermissions.verifyWorkspacePermissions(snapshotPath);
```

### Automatic Setup / الإعداد التلقائي

Permissions are automatically set when:
- Snapshot workspace is created
- Called from `WorkspaceSnapshotService.createSnapshot()`

## Permission Details / تفاصيل الصلاحيات

### Directory Permissions (755)
```
Owner:   rwx (read, write, execute)
Group:   r-x (read, execute)
Others:  r-x (read, execute)
```

### File Permissions (644)
```
Owner:   rw- (read, write)
Group:   r-- (read)
Others:  r-- (read)
```

### Executable Files
- Scripts (`.sh`, `.py`, `.js`, `.ts`) get `+x` permission
- Preserves existing executable permissions

## Verification / التحقق

The system verifies permissions after setting them:

```typescript
// Check if we can read and write
const hasPermissions = await workspacePermissions.verifyWorkspacePermissions(snapshotPath);
```

## Troubleshooting / استكشاف الأخطاء

### Permission Denied Errors

If you see permission errors:

1. **Check ownership**:
   ```bash
   ls -ld workspace-snapshots/
   ```

2. **Check permissions**:
   ```bash
   ls -la workspace-snapshots/
   ```

3. **Manually fix** (if needed):
   ```bash
   chown -R github:github workspace-snapshots/
   chmod -R 755 workspace-snapshots/
   ```

### Agent Cannot Write Files

If agent cannot write files in snapshot:

1. Verify snapshot permissions:
   ```bash
   ls -la workspace-snapshots/<snapshot-name>/
   ```

2. Check if agent runs as correct user:
   ```bash
   ps aux | grep agent
   ```

3. Ensure snapshot ownership matches agent user:
   ```bash
   chown -R $(whoami):$(whoami) workspace-snapshots/<snapshot-name>/
   ```

## Best Practices / أفضل الممارسات

1. ✅ **Always use snapshot workspaces** - Never modify original repo
2. ✅ **Permissions set automatically** - No manual intervention needed
3. ✅ **Verify after creation** - System checks permissions automatically
4. ✅ **Same user ownership** - Agent and workspace owned by same user

## Configuration / الإعداد

Permissions are set based on:
- Current user (`$USER` environment variable)
- Default: `github` user
- Can be overridden via `owner` parameter

## Security Notes / ملاحظات الأمن

- Snapshot workspaces are isolated from original repo
- Permissions are restrictive (644 for files, 755 for dirs)
- Only owner has write access
- Original workspace permissions are never changed
