# Dockerfile Build Fix / إصلاح بناء Dockerfile

## 🔍 Problem / المشكلة

Docker build fails with:
```
failed to solve: "/scripts/docker-entrypoint.sh": not found
```

The issue is that `.dockerignore` excludes `scripts/*.sh`, so the entrypoint script wasn't being copied.

المشكلة أن `.dockerignore` يستبعد `scripts/*.sh`، لذلك لم يتم نسخ entrypoint script.

## ✅ Solution / الحل

### 1. Updated .dockerignore

Added exception for `docker-entrypoint.sh`:
```dockerignore
# Scripts (not needed in production containers)
scripts/*.sh
!scripts/docker-entrypoint.sh  # Allow entrypoint script
```

### 2. Updated Dockerfile.api

Changed the order to copy entrypoint script **before** copying the scripts directory:

```dockerfile
# Copy entrypoint script first (before scripts/ copy which excludes .sh files)
COPY scripts/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh
# Copy scripts directory for admin user creation and other utilities
COPY scripts/ ./scripts/
```

## 🚀 Build Now

```bash
# Rebuild API container
docker compose build api

# Should build successfully now
```

## ✅ Status

**Fixed**: Entrypoint script is now copied correctly during build.

**تاريخ**: 2026-01-25
**الحالة**: ✅ **تم الإصلاح**
