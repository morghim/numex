# Container API Logging Fix / إصلاح سجلات API للحاوية

## Problem / المشكلة

Container API logs were not appearing on the console in real-time. Only entrypoint logs (shell echo) were visible immediately, while `console.log()` and `process.stdout.write()` output was buffered and appeared delayed or only on container restart.

## Root Cause / السبب الجذري

Node.js buffers `console.log()` and `process.stdout.write()` output when stdout is not a TTY (detached Docker containers). This causes logs to appear delayed or only on container restart.

## Solution Applied / الحل المطبق

### 1. **Dockerfile Update** (`Dockerfile.api`)
- ✅ Installed `coreutils` package which provides `stdbuf` utility
- Required for line-buffering functionality

### 2. **Entrypoint Script Enhancement** (`scripts/docker-entrypoint.sh`)
- ✅ Added `stdbuf -oL -eL` wrapper to ensure line-buffered output
- `-oL`: line-buffered stdout (output appears after each newline)
- `-eL`: line-buffered stderr (errors appear immediately)
- Works with both `gosu` and `su` user switching methods
- Falls back gracefully if `stdbuf` is not available

### 3. **Environment Variables** (`docker-compose.yml`)
- ✅ Added `NODE_OPTIONS=--no-warnings` to reduce Node.js buffering
- ✅ Added `PYTHONUNBUFFERED=1` for any Python scripts (if used)

## How It Works / كيف يعمل

1. **stdbuf** intercepts the Node.js process and forces line-buffered I/O
2. Each `console.log()` and `process.stdout.write()` call immediately flushes to Docker's logging system
3. Logs appear in real-time with `docker compose logs -f api`

## Testing / الاختبار

After rebuilding the container:

```bash
# Rebuild API container
docker compose build api

# Restart API container
docker compose restart api

# Follow logs in real-time
docker compose logs -f api

# In another terminal, make a request
curl http://localhost:3001/health

# You should see logs appear immediately in the first terminal
```

## Expected Behavior / السلوك المتوقع

- ✅ Entrypoint logs appear immediately (as before)
- ✅ Server startup logs appear immediately
- ✅ All `console.log()` output appears in real-time
- ✅ All `process.stdout.write()` output appears in real-time
- ✅ Request handling logs appear immediately
- ✅ Error logs appear immediately

## Files Modified / الملفات المعدلة

1. ✅ `Dockerfile.api` - Installed coreutils package
2. ✅ `scripts/docker-entrypoint.sh` - Added stdbuf wrapper
3. ✅ `docker-compose.yml` - Added unbuffered environment variables

## Notes / ملاحظات

- `stdbuf` is a standard Linux utility (part of coreutils)
- Line-buffering means output flushes after each newline character
- This is the standard solution for unbuffered logging in Docker containers
- No performance impact, only ensures immediate log visibility
- Works with both root and non-root user execution

## Verification / التحقق

To verify the fix is working:

```bash
# Check if stdbuf is available in container
docker compose exec api which stdbuf

# Should output: /usr/bin/stdbuf

# Check environment variables
docker compose exec api env | grep NODE_OPTIONS
docker compose exec api env | grep PYTHONUNBUFFERED

# Should show:
# NODE_OPTIONS=--no-warnings
# PYTHONUNBUFFERED=1

# Test real-time logging
docker compose logs -f api &
curl http://localhost:3001/health
# Logs should appear immediately
```
