# Temporal Worker Error Fix / إصلاح أخطاء Temporal Worker

## Problem / المشكلة

The Temporal worker was failing with error:
```
Error: Failed to get task: no such table: tasks
```

## Root Cause / السبب الجذري

The database in the Docker container was initialized but migrations were not automatically run, so the `tasks` table (and potentially other tables) were missing.

## Solution / الحل

### 1. Enhanced Auto-Migration Logic

Updated `src/database/db.ts` to:
- Check for both `projects` AND `tasks` tables (not just `projects`)
- Try multiple migration paths:
  - `process.cwd()/src/database/migrations` (host)
  - `__dirname/migrations` (relative)
  - `/app/src/database/migrations` (Docker container)

### 2. Manual Migration Script

Created `scripts/run-migrations.ts` to manually run migrations:
```bash
npx tsx scripts/run-migrations.ts /home/github/numrh-platform
```

### 3. Container Migration

Run migrations inside the Docker container:
```bash
docker compose exec temporal-worker sh -c "cd /app && npx tsx -e \"import {createProjectDatabase} from './src/database/db.js'; const db = createProjectDatabase('/home/github/numrh-platform'); db.initialize().then(() => db.runMigrations('/app/src/database/migrations')).then(() => { console.log('Done'); db.close(); });\""
```

## Verification / التحقق

### Check Tables Exist

```bash
docker compose exec temporal-worker sh -c "cd /app && npx tsx -e \"import {createProjectDatabase} from './src/database/db.js'; const db = createProjectDatabase('/home/github/numrh-platform'); db.initialize().then(() => { const dbInstance = db.getDatabase(); const result = dbInstance.prepare('SELECT name FROM sqlite_master WHERE type = ?').all('table'); console.log('Tables:', result.map(r => r.name).join(', ')); db.close(); });\""
```

Expected output:
```
Tables: projects, agents, tasks, sessions, knowledge_base, sync_state
```

### Check Worker Logs

```bash
docker compose logs temporal-worker --tail 100 | grep -E "(Error|Failed|no such table)"
```

Should show no recent errors.

### Test Workflow

```bash
# Start a task workflow
npm run cli task start <task-id> --workspace /home/github/numrh-platform

# Check logs
docker compose logs temporal-worker --tail 50
```

Should show:
```
✅ Database initialized: /home/github/numrh-platform/.opencode/database.db
[INFO] Starting agent coordination workflow
```

## Files Modified / الملفات المعدلة

1. **`src/database/db.ts`**
   - Enhanced `initialize()` to check for both `projects` and `tasks` tables
   - Added multiple migration path attempts
   - Better error handling

2. **`scripts/run-migrations.ts`** (new)
   - Script to manually run migrations for a workspace

## Status / الحالة

✅ **FIXED** - Worker now automatically runs migrations if tables are missing.

## Notes / ملاحظات

- Migrations are now automatically run when database is initialized
- If auto-migration fails, use the manual script
- Always ensure migrations run before starting workflows
- The database path in container is `/home/github/numrh-platform/.opencode/database.db` (mounted from host)
