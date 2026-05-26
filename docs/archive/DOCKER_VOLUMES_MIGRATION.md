# Docker Volumes Migration / ترحيل أحجام Docker

## 🔍 Problem / المشكلة

Permission errors when creating workspace directories because bind mounts inherit host permissions:
```
EACCES: permission denied, mkdir '/workspace/numrh-development'
```

أخطاء الصلاحيات عند إنشاء مجلدات workspace لأن bind mounts ترث صلاحيات الـ host.

## ✅ Solution / الحل

Migrated all workspace-related directories from bind mounts to **Docker named volumes**. Named volumes are managed by Docker and automatically handle permissions correctly.

تم ترحيل جميع المجلدات المتعلقة بـ workspace من bind mounts إلى **Docker named volumes**. Named volumes تُدار بواسطة Docker وتتعامل تلقائيًا مع الصلاحيات بشكل صحيح.

## 🔧 Changes Applied / التغييرات المطبقة

### Services Updated

#### 1. **API Service**
- **Before**: `./workspaces/numrh-platform:/workspace:rw`
- **After**: `api-workspace:/workspace:rw`

#### 2. **Worker Service**
- **Before**: `./workspaces/numrh-platform:/workspace:rw`
- **After**: `worker-workspace:/workspace:rw`

#### 3. **Webhook Service**
- **Before**: `./workspaces/numrh-platform:/workspace:rw`
- **After**: `webhook-workspace:/workspace:rw`

### Volumes Created

All services now use named volumes:

```yaml
volumes:
  # API service volumes
  api-workspace:
  api-data:
  api-logs:
  api-snapshots:
  
  # Worker service volumes
  worker-workspace:
  worker-workspaces:
  worker-snapshots:
  worker-logs:
  
  # Webhook service volumes
  webhook-workspace:
  webhook-data:
  webhook-logs:
  webhook-snapshots:
```

## 📋 Migration Steps / خطوات الترحيل

### Option 1: Fresh Start (Recommended)

If you don't need existing data:

```bash
# Stop all containers
docker compose down

# Remove old volumes (optional - only if you want to start fresh)
docker volume prune

# Start with new volumes
docker compose up -d
```

### Option 2: Migrate Existing Data

If you have important data in bind mounts:

```bash
# 1. Stop containers
docker compose down

# 2. Create temporary container to copy data
docker run --rm -v $(pwd)/workspaces:/source -v numrh-development-platform_api-workspace:/dest alpine sh -c "cp -r /source/* /dest/"

# 3. Start with new volumes
docker compose up -d
```

## 🎯 Benefits / الفوائد

### ✅ Advantages

1. **No Permission Issues**: Docker manages permissions automatically
2. **Better Performance**: Named volumes are optimized by Docker
3. **Easier Backup**: Use `docker volume` commands
4. **Isolation**: Each service has its own volumes
5. **Portability**: Works the same on any host

### ⚠️ Considerations

1. **Data Location**: Volumes are stored in Docker's volume directory (usually `/var/lib/docker/volumes/`)
2. **Access from Host**: Need to use `docker run` to access volume contents
3. **Backup**: Use `docker volume` commands instead of direct file access

## 📝 Accessing Volume Data / الوصول إلى بيانات Volume

### View Volume Contents

```bash
# List all volumes
docker volume ls

# Inspect a volume
docker volume inspect numrh-development-platform_api-workspace

# Access volume contents
docker run --rm -v numrh-development-platform_api-workspace:/data alpine ls -la /data
```

### Backup Volume

```bash
# Backup workspace volume
docker run --rm -v numrh-development-platform_api-workspace:/source -v $(pwd):/backup alpine tar czf /backup/api-workspace-backup.tar.gz -C /source .
```

### Restore Volume

```bash
# Restore workspace volume
docker run --rm -v numrh-development-platform_api-workspace:/dest -v $(pwd):/backup alpine tar xzf /backup/api-workspace-backup.tar.gz -C /dest
```

## 🔄 Rollback / التراجع

If you need to rollback to bind mounts:

1. Revert `docker-compose.yml` changes
2. Stop containers: `docker compose down`
3. Remove named volumes: `docker volume rm <volume-name>`
4. Restart: `docker compose up -d`

## ✅ Status

**Migrated**: All workspace directories now use Docker named volumes.

**تاريخ**: 2026-01-25
**الحالة**: ✅ **تم الترحيل**

## 🚀 Next Steps

1. **Restart services**:
   ```bash
   docker compose down
   docker compose up -d
   ```

2. **Verify**:
   ```bash
   # Check volumes created
   docker volume ls | grep numrh-development-platform
   
   # Test creating a project from UI
   # Should work without permission errors
   ```

3. **Monitor**:
   ```bash
   # Watch API logs
   docker compose logs -f api
   ```

---

**Note**: After migration, workspace data is stored in Docker volumes. Use `docker volume` commands to manage backups and access.
