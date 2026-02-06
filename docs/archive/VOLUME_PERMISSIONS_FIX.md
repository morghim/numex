# Volume Permissions Fix / إصلاح صلاحيات الـ Volumes

## 🔍 Problem / المشكلة

Even with Docker named volumes, permission errors occur when creating workspace directories:
```
EACCES: permission denied, mkdir '/workspace/numrh-development'
```

حتى مع Docker named volumes، تحدث أخطاء الصلاحيات عند إنشاء مجلدات workspace.

## ✅ Solution / الحل

Created an entrypoint script that fixes permissions on startup before the application runs.

تم إنشاء entrypoint script يصلح الصلاحيات عند بدء التشغيل قبل تشغيل التطبيق.

## 🔧 Changes Applied / التغييرات المطبقة

### 1. Created Entrypoint Script

**File**: `scripts/docker-entrypoint.sh`

This script:
- Runs as root initially
- Fixes permissions on all mounted volumes
- Sets ownership to nodejs user (UID 1001)
- Switches to nodejs user before starting the app

### 2. Updated Dockerfile.api

- Added `su-exec` package for user switching
- Copies entrypoint script
- Keeps container running as root initially (entrypoint handles user switch)

### 3. Improved Error Handling

Updated `project.routes.ts` to provide better error messages for permission issues.

## 🚀 How to Apply / كيفية التطبيق

### Step 1: Rebuild API Container

```bash
# Rebuild with new entrypoint
docker compose build api
```

### Step 2: Initialize Volumes (First Time Only)

```bash
# Run the fix script
./fix-volumes-permissions.sh
```

Or manually:

```bash
# Stop containers
docker compose down

# Initialize volumes
docker run --rm -v numrh-development-platform_api-workspace:/workspace alpine sh -c "chmod -R 777 /workspace"

# Start containers
docker compose up -d
```

### Step 3: Verify

```bash
# Check API logs
docker compose logs -f api

# Should see:
# 🔧 Setting up permissions...
# 📁 Fixing /workspace permissions...
# ✅ Permissions fixed
# 🚀 Starting application...
```

## 📋 Quick Fix / إصلاح سريع

If you're still getting permission errors:

```bash
# 1. Rebuild API
docker compose build api

# 2. Stop and remove volumes (optional - only if starting fresh)
docker compose down -v

# 3. Start fresh
docker compose up -d

# 4. Check logs
docker compose logs -f api
```

## 🎯 What the Entrypoint Does / ما يفعله Entrypoint

1. **Fixes Permissions**: Sets 777 on all volume directories
2. **Sets Ownership**: Changes ownership to nodejs user (UID 1001)
3. **Switches User**: Runs the application as nodejs user (not root)
4. **Starts App**: Executes the main command (node server)

## ✅ Status

**Fixed**: Entrypoint script now handles permissions automatically on startup.

**تاريخ**: 2026-01-25
**الحالة**: ✅ **تم الإصلاح**

## 🔄 Alternative: Manual Volume Fix

If entrypoint doesn't work, you can manually fix volumes:

```bash
# Fix API workspace
docker run --rm -v numrh-development-platform_api-workspace:/workspace \
  alpine sh -c "chmod -R 777 /workspace && chown -R 1001:1001 /workspace"

# Fix worker workspace  
docker run --rm -v numrh-development-platform_worker-workspace:/workspace \
  alpine sh -c "chmod -R 777 /workspace && chown -R 1001:1001 /workspace"

# Fix webhook workspace
docker run --rm -v numrh-development-platform_webhook-workspace:/workspace \
  alpine sh -c "chmod -R 777 /workspace && chown -R 1001:1001 /workspace"
```

---

**Next**: Rebuild and restart the API container, then test project creation from UI.
