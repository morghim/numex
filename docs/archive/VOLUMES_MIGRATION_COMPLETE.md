# Docker Volumes Migration Complete / اكتمال ترحيل أحجام Docker

## ✅ Migration Complete

All workspace-related directories have been migrated from bind mounts to **Docker named volumes** to avoid permission issues.

تم ترحيل جميع المجلدات المتعلقة بـ workspace من bind mounts إلى **Docker named volumes** لتجنب مشاكل الصلاحيات.

## 🔧 What Changed / ما الذي تغير

### Services Updated

1. **API Service** (`opencode-api`)
   - Workspace: `api-workspace:/workspace`
   - Data: `api-data:/app/data`
   - Logs: `api-logs:/app/logs`
   - Snapshots: `api-snapshots:/app/workspace-snapshots`

2. **Worker Service** (`temporal-worker`)
   - Workspace: `worker-workspace:/workspace`
   - Workspaces: `worker-workspaces:/app/workspaces`
   - Snapshots: `worker-snapshots:/app/workspace-snapshots`
   - Logs: `worker-logs:/app/logs`

3. **Webhook Service** (`opencode-webhook`)
   - Workspace: `webhook-workspace:/workspace`
   - Data: `webhook-data:/app/data`
   - Logs: `webhook-logs:/app/logs`
   - Snapshots: `webhook-snapshots:/app/workspace-snapshots`

## 🚀 Next Steps / الخطوات التالية

### 1. Restart Services

```bash
# Stop all services
docker compose down

# Start with new volumes
docker compose up -d
```

### 2. Verify Volumes Created

```bash
# List all volumes
docker volume ls | grep numrh-development-platform

# Should see:
# - numrh-development-platform_api-workspace
# - numrh-development-platform_api-data
# - numrh-development-platform_api-logs
# - numrh-development-platform_api-snapshots
# - numrh-development-platform_worker-workspace
# - numrh-development-platform_worker-workspaces
# - numrh-development-platform_worker-snapshots
# - numrh-development-platform_worker-logs
# - numrh-development-platform_webhook-workspace
# - numrh-development-platform_webhook-data
# - numrh-development-platform_webhook-logs
# - numrh-development-platform_webhook-snapshots
```

### 3. Test Project Creation

1. Open UI: `http://your-server/api` (or through nginx)
2. Login
3. Go to Projects
4. Create new project with workspace path: `numrh-development`
5. Should work without permission errors! ✅

## 📊 Benefits / الفوائد

### ✅ Advantages

- **No Permission Issues**: Docker manages all permissions automatically
- **Workspace Creation**: Can create any workspace subdirectory without permission errors
- **Better Performance**: Named volumes are optimized by Docker
- **Isolation**: Each service has its own volumes
- **Easier Management**: Use `docker volume` commands

### 📝 Volume Management

#### List Volumes
```bash
docker volume ls
```

#### Inspect Volume
```bash
docker volume inspect numrh-development-platform_api-workspace
```

#### Backup Volume
```bash
docker run --rm \
  -v numrh-development-platform_api-workspace:/source \
  -v $(pwd):/backup \
  alpine tar czf /backup/api-workspace-backup.tar.gz -C /source .
```

#### Restore Volume
```bash
docker run --rm \
  -v numrh-development-platform_api-workspace:/dest \
  -v $(pwd):/backup \
  alpine tar xzf /backup/api-workspace-backup.tar.gz -C /dest
```

#### Remove Volume (if needed)
```bash
docker volume rm numrh-development-platform_api-workspace
```

## ⚠️ Important Notes / ملاحظات مهمة

1. **Data Location**: Volumes are stored in Docker's volume directory (usually `/var/lib/docker/volumes/`)

2. **Access from Host**: To access volume contents from host:
   ```bash
   docker run --rm -v numrh-development-platform_api-workspace:/data alpine ls -la /data
   ```

3. **Backup Strategy**: Use `docker volume` commands for backups instead of direct file access

4. **Shared Workspace**: If you need services to share the same workspace, consider using a single shared volume

## ✅ Status

**Migration Complete**: All services now use Docker named volumes.

**تاريخ**: 2026-01-25
**الحالة**: ✅ **اكتمل الترحيل**

---

**Ready to use!** Restart services and test project creation from UI.
