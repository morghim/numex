# Docker Permissions Fix / إصلاح صلاحيات Docker

## 🔍 Problem / المشكلة

The API container fails to start with:
```
EACCES: permission denied, mkdir '/app/data/database.db'
```

The issue is that the mounted volume `./data:/app/data:rw` has permissions that don't allow the `nodejs` user (UID 1001) to write to it.

المشكلة أن الحجم المحمول `./data:/app/data:rw` لديه صلاحيات لا تسمح للمستخدم `nodejs` (UID 1001) بالكتابة فيه.

## ✅ Solution / الحل

### Option 1: Fix Host Directory Permissions (Recommended)

Fix permissions on the host `data` directory:

```bash
# Make data directory writable
chmod -R 777 ./data

# Or set ownership to match container user (UID 1001)
sudo chown -R 1001:1001 ./data
chmod -R 755 ./data
```

### Option 2: Create Data Directory with Correct Permissions

```bash
# Remove old data directory if needed
rm -rf ./data

# Create with proper permissions
mkdir -p ./data
chmod 777 ./data
```

### Option 3: Use Docker Volume Instead of Bind Mount

Update `docker-compose.yml` to use a named volume:

```yaml
api:
  volumes:
    - api-data:/app/data:rw  # Use named volume instead

volumes:
  api-data:  # Named volume managed by Docker
```

## 🔧 Changes Applied / التغييرات المطبقة

### 1. Updated Dockerfile.api

Added better error handling and ensured all directories have proper permissions:

```dockerfile
# Create required directories with proper permissions
RUN mkdir -p /app/workspace-snapshots /app/workspaces /app/logs /app/data && \
    chown -R nodejs:nodejs /app && \
    chmod -R 755 /app/data && \
    chmod -R 755 /app/logs && \
    chmod -R 755 /app/workspace-snapshots
```

### 2. Updated Database Initialization

Added better error handling for permission issues:

```typescript
try {
  await fs.mkdir(dbDir, { recursive: true });
} catch (mkdirError: any) {
  if (mkdirError.code === 'EACCES') {
    throw new Error(`Permission denied creating database directory: ${dbDir}. Check directory permissions.`);
  }
  throw mkdirError;
}
```

## 📋 Quick Fix / إصلاح سريع

Run this command to fix permissions immediately:

```bash
# Fix permissions on data directory
chmod -R 777 ./data

# Restart API container
docker compose restart api
```

## 🎯 Verification / التحقق

After fixing permissions, verify:

```bash
# Check permissions
ls -la ./data

# Should show: drwxrwxrwx or drwxr-xr-x with proper ownership

# Check container can write
docker exec opencode-api touch /app/data/test.txt
docker exec opencode-api rm /app/data/test.txt

# If this works, permissions are correct
```

## ✅ Status

**Fixed**: Better error handling and permission guidance added.

**تاريخ**: 2026-01-25
**الحالة**: ✅ **تم الإصلاح**
