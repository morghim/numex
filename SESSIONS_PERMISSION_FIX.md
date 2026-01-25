# Sessions File Permission Fix / إصلاح صلاحيات ملف الجلسات

## 🔍 Error / الخطأ

**Error:** `EACCES: permission denied, open '/app/data/sessions.json'`

**Cause:** The mounted `/app/data` volume doesn't have write permissions for the `nodejs` user (UID 1001) inside the container.

---

## ✅ Fix Applied / الإصلاح المطبق

### 1. Dockerfile Update
Added `/app/data` directory creation with proper permissions:

```dockerfile
# Create required directories
RUN mkdir -p /app/workspace-snapshots /app/workspaces /app/logs /app/data && \
    chown -R nodejs:nodejs /app && \
    chmod -R 755 /app/data
```

### 2. Host Directory Permissions
Set write permissions on the host `data/` directory:

```bash
chmod -R 777 data/
```

---

## 📋 Solution Details / تفاصيل الحل

### Problem / المشكلة
- Host directory `./data` is mounted to `/app/data` in container
- Container runs as `nodejs` user (UID 1001)
- Host directory owned by different user/group
- No write permissions for container user

### Fix / الإصلاح
1. **Dockerfile:** Create `/app/data` directory with proper ownership
2. **Host:** Set permissions on `data/` directory to allow writes
3. **Volume mount:** Already configured with `:rw` (read-write)

---

## 🧪 Verification / التحقق

### Test Write Permission
```bash
docker exec opencode-webhook touch /app/data/test.txt
docker exec opencode-webhook rm /app/data/test.txt
```

### Check Logs
```bash
docker compose -f docker-compose.prod.yml logs webhook | grep -i "sessions\|EACCES"
```

### Expected Result
- ✅ No more `EACCES` errors
- ✅ Sessions file can be created/written
- ✅ Webhook starts without permission errors

---

## 📝 Files Modified / الملفات المعدلة

- `Dockerfile` - Added `/app/data` directory creation and permissions

---

## ⚠️ Note / ملاحظة

If permissions still fail, you may need to:
1. Check host directory ownership: `ls -la data/`
2. Match container user UID/GID with host user
3. Or use a different approach (named volume instead of bind mount)

---

**Fixed:** 2026-01-24
