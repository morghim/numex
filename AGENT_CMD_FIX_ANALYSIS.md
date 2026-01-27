# Agent Command Path Resolution Fix - Deep Analysis

## 🔍 Problem Analysis

### Error Message
```
💬 Comment preview: ❌ **Command failed**

Command: `/plan`
Error: Agent command not found at /home/github/.local/bin/age...
⏭️ Skipping our own comment (command-run marker)
```

### Root Cause

The error occurred when the webhook server tried to execute the `/plan` command. The issue was a **path mismatch** between the host system and the Docker container:

1. **Host System:**
   - Agent command exists at: `/home/github/.local/bin/agent`
   - This is a symlink to: `/home/github/.local/share/cursor-agent/versions/2026.01.23-916f423/cursor-agent`

2. **Docker Container (`opencode-api`):**
   - Agent command exists at: `/usr/local/bin/agent` (symlink to `/root/.local/bin/agent`)
   - Agent is also available via PATH at: `/root/.local/bin/agent`
   - **BUT** the code was looking for: `/home/github/.local/bin/agent` (which doesn't exist in container)

3. **Configuration Issue:**
   - The `AGENT_CMD` environment variable was **commented out** in `docker-compose.yml` for the `api` service
   - The code defaulted to `/home/github/.local/bin/agent` (host path) from `src/config/index.ts`
   - `fs.access()` check failed because the path doesn't exist in the container

### Code Flow

1. Webhook receives `/plan` command → `src/webhook-server.ts:627`
2. Calls `agentService.spawnAgentAndCollectResponse()` → `src/webhook-server.ts:663`
3. Internally calls `verifyAgent()` → `src/services/cursor-agent.service.ts:58`
4. `fs.access(this.agentCmd)` fails → throws error
5. Error caught and formatted → `src/webhook-server.ts:1790-1796`
6. Error message posted as GitHub comment

## ✅ Solution Implemented

### Fix 1: Set AGENT_CMD in Docker Compose

**File:** `docker-compose.yml`

**Change:**
```yaml
# Before (commented out):
#      - AGENT_CMD=${AGENT_CMD:-/usr/local/bin/agent}

# After (enabled):
      - AGENT_CMD=${AGENT_CMD:-/usr/local/bin/agent}
```

This ensures the container uses the correct path (`/usr/local/bin/agent`) by default.

### Fix 2: Enhanced Path Resolution with Fallback

**Files:**
- `src/services/cursor-agent.service.ts`
- `src/services/agent.ts`

**Enhancement:**
The `verifyAgent()` method now checks multiple possible paths in order:

1. User-specified or config path (`this.agentCmd`)
2. `/usr/local/bin/agent` (common container path)
3. `/root/.local/bin/agent` (root user path in containers)
4. `/home/github/.local/bin/agent` (host development path)

**Benefits:**
- **Resilient:** Works even if `AGENT_CMD` is not set correctly
- **Flexible:** Automatically finds agent in different environments
- **Better Error Messages:** Shows all checked paths when agent is not found

### Fix 3: Improved Error Messages

**Before:**
```
Agent command not found at /home/github/.local/bin/agent. Please set AGENT_CMD environment variable.
```

**After:**
```
Agent command not found. Checked paths:
  - /home/github/.local/bin/agent
  - /usr/local/bin/agent
  - /root/.local/bin/agent
  - /home/github/.local/bin/agent

Please set AGENT_CMD environment variable to the correct path.
```

This makes debugging much easier by showing all attempted paths.

## 🧪 Verification

### Container Environment Check

```bash
# Check agent location in container
docker exec opencode-api which agent
# Output: /root/.local/bin/agent

# Check symlink
docker exec opencode-api ls -la /usr/local/bin/agent
# Output: lrwxrwxrwx 1 root root 22 Jan 26 14:25 /usr/local/bin/agent -> /root/.local/bin/agent

# Verify AGENT_CMD is set (after fix)
docker exec opencode-api env | grep AGENT_CMD
# Expected: AGENT_CMD=/usr/local/bin/agent
```

## 📋 Files Modified

1. **docker-compose.yml**
   - Enabled `AGENT_CMD` environment variable for `api` service
   - Default value: `/usr/local/bin/agent` (container path)

2. **src/services/cursor-agent.service.ts**
   - Enhanced `verifyAgent()` with multi-path fallback
   - Improved error messages

3. **src/services/agent.ts**
   - Enhanced `verifyAgent()` with multi-path fallback
   - Improved error messages

## 🚀 Deployment Steps

1. **Update docker-compose.yml:**
   ```bash
   # The fix is already applied, just restart the service
   docker-compose restart api
   ```

2. **Or rebuild if needed:**
   ```bash
   docker-compose up -d --build api
   ```

3. **Verify the fix:**
   ```bash
   # Check environment variable
   docker exec opencode-api env | grep AGENT_CMD
   
   # Test agent command
   docker exec opencode-api /usr/local/bin/agent --version
   ```

## 🔄 How It Works Now

1. **Priority Order:**
   - If `AGENT_CMD` is set → use that path
   - If not set → check common container paths
   - If still not found → check host development paths
   - If none found → show comprehensive error with all checked paths

2. **Automatic Path Discovery:**
   - The code automatically finds the agent even if `AGENT_CMD` is not set
   - Updates `this.agentCmd` to the found path for subsequent use
   - Logs which path was found for debugging

## 🎯 Benefits

1. **Resilience:** Works in multiple environments (host, container, different user setups)
2. **User-Friendly:** Clear error messages showing all checked paths
3. **Backward Compatible:** Still respects `AGENT_CMD` if set
4. **Self-Healing:** Automatically finds agent even with misconfiguration

## 📝 Notes

- The error message truncation (`age...` instead of `agent`) was likely due to log output or comment preview limits
- The fix ensures the agent is found before any execution, preventing the error
- Both agent services (`cursor-agent.service.ts` and `agent.ts`) were updated for consistency
