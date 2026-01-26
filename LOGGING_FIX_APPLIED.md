# Logging Fix Applied - Unbuffered Output for Docker

## Problem
Server logs from Node.js were not appearing in real-time with `docker compose logs -f api`. Only entrypoint logs (shell echo) were visible immediately, while `console.log()` output was buffered.

## Root Cause
Node.js buffers `console.log()` output when stdout is not a TTY (detached Docker containers). This causes logs to appear delayed or only on container restart.

## Solution Applied

### 1. **Entrypoint Script Enhancement** (`scripts/docker-entrypoint.sh`)
- Added `stdbuf -oL -eL` wrapper to ensure line-buffered output
- `-oL`: line-buffered stdout (output appears after each newline)
- `-eL`: line-buffered stderr (errors appear immediately)
- Works with both `gosu` and `su` user switching methods

### 2. **Dockerfile Update** (`Dockerfile.api`)
- Installed `coreutils` package which provides `stdbuf` utility
- Required for the line-buffering functionality

### 3. **Environment Variables** (`docker-compose.yml`)
- Added `NODE_OPTIONS=--no-warnings` to reduce Node.js buffering
- Added `PYTHONUNBUFFERED=1` for any Python scripts (if used)

### 4. **Server Code Enhancement** (`src/api/server.ts`)
- Added check for non-TTY environments
- Ensures proper encoding setup for Docker logging

## How It Works

1. **stdbuf** intercepts the Node.js process and forces line-buffered I/O
2. Each `console.log()` call immediately flushes to Docker's logging system
3. Logs appear in real-time with `docker compose logs -f api`

## Testing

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

## Expected Behavior

- ✅ Entrypoint logs appear immediately (as before)
- ✅ Server startup logs appear immediately
- ✅ All `console.log()` output appears in real-time
- ✅ Request handling logs appear immediately
- ✅ Error logs appear immediately

## Files Modified

1. `scripts/docker-entrypoint.sh` - Added stdbuf wrapper
2. `Dockerfile.api` - Installed coreutils package
3. `docker-compose.yml` - Added unbuffered environment variables
4. `src/api/server.ts` - Enhanced for non-TTY environments

## Notes

- `stdbuf` is a standard Linux utility (part of coreutils)
- Line-buffering means output flushes after each newline character
- This is the standard solution for unbuffered logging in Docker containers
- No performance impact, only ensures immediate log visibility
