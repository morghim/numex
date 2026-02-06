# Docker Data Persistence Fix / إصلاح استمرارية البيانات في Docker

## 🔍 Problem / المشكلة

After restarting the API container in Docker Compose, all data (users, sessions, etc.) is lost because the database is stored inside the container instead of a mounted volume.

بعد إعادة تشغيل حاوية API في Docker Compose، تُفقد جميع البيانات (المستخدمين، الجلسات، إلخ) لأن قاعدة البيانات مخزنة داخل الحاوية بدلاً من volume مُحمل.

## ✅ Solution / الحل

The issue is that `auth.service.ts` uses a hardcoded path that doesn't use the `DATABASE_PATH` environment variable. The Docker Compose file sets `DATABASE_PATH=/app/data/database.db` and mounts `./data:/app/data:rw`, but the code doesn't use it.

المشكلة أن `auth.service.ts` يستخدم مسارًا ثابتًا لا يستخدم متغير البيئة `DATABASE_PATH`. ملف Docker Compose يحدد `DATABASE_PATH=/app/data/database.db` ويحمل `./data:/app/data:rw`، لكن الكود لا يستخدمه.

## 🔧 Fix Applied / الإصلاح المطبق

### 1. Updated `auth.service.ts` to use `DATABASE_PATH` environment variable

**Before**:
```typescript
const AUTH_DB_PATH = join(process.cwd(), '.opencode', 'auth.db');
```

**After**:
```typescript
// Use DATABASE_PATH environment variable if set, otherwise use default location
const AUTH_DB_PATH = process.env.DATABASE_PATH || join(process.cwd(), '.opencode', 'auth.db');
```

### 2. Docker Compose Configuration

The Docker Compose file already has the correct configuration:

```yaml
api:
  environment:
    - DATABASE_PATH=/app/data/database.db
  volumes:
    - ./data:/app/data:rw  # This mounts the data directory
```

## 📋 Verification Steps / خطوات التحقق

1. **Check current database location**:
   ```bash
   # In Docker container
   docker exec opencode-api ls -la /app/data/
   ```

2. **Verify environment variable**:
   ```bash
   docker exec opencode-api env | grep DATABASE_PATH
   # Should show: DATABASE_PATH=/app/data/database.db
   ```

3. **Check host data directory**:
   ```bash
   ls -la ./data/
   # Should show database.db file
   ```

4. **Test persistence**:
   ```bash
   # Create a user
   docker exec opencode-api tsx scripts/create-admin-user.ts
   
   # Restart container
   docker compose restart api
   
   # Verify user still exists
   docker exec opencode-api tsx scripts/create-admin-user.ts
   # Should show "User already exists" or similar
   ```

## 🎯 What This Fixes / ما الذي يصلحه

- ✅ Database persists across container restarts
- ✅ Users remain after restart
- ✅ Sessions remain after restart
- ✅ All authentication data persists

## 📝 Additional Notes / ملاحظات إضافية

### Database Location

- **In Docker**: `/app/data/database.db` (mounted from `./data/database.db` on host)
- **Local Development**: `.opencode/auth.db` (default fallback)

### Backup Recommendation

To backup the database:
```bash
# Backup before restart
cp ./data/database.db ./data/database.db.backup

# Restore if needed
cp ./data/database.db.backup ./data/database.db
```

### Migration from Old Location

If you have an existing database at `.opencode/auth.db`:

1. Stop the API container:
   ```bash
   docker compose stop api
   ```

2. Copy the database:
   ```bash
   mkdir -p ./data
   cp .opencode/auth.db ./data/database.db
   ```

3. Restart the container:
   ```bash
   docker compose up -d api
   ```

## ✅ Status

**Fixed**: Database now uses the mounted volume and persists across restarts.

**تاريخ**: 2026-01-25
**الحالة**: ✅ **تم الإصلاح**
