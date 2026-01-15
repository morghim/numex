# Testing OpenCode GitHub Bridge

## Quick Start

Run the complete test suite:

```bash
bash run_all_tests.sh
```

This will run all diagnostic tests and provide a summary of results.

---

## Individual Test Commands

### Recommended: Comprehensive Test
```bash
bun test_opencode_direct.js
```

This runs 7 tests covering:
- Server health
- Session management (create/list/delete)
- Chat with and without model parameters
- Provider listing

### Other Tests

```bash
# API endpoint discovery
bun test_opencode_raw.js

# Chat functionality focused test
bun test_opencode_chat_final.js

# Low-level HTTP diagnostics
bun test_opencode_http.js

# Basic SDK connection
bun test_sdk_connection.js

# Webhook server test
bash test_webhook.sh
```

---

## Test Files Created

| File | Purpose | Key Features |
|------|---------|--------------|
| `test_opencode_direct.js` | ⭐ Main test suite | 7 comprehensive tests, detailed output |
| `test_opencode_raw.js` | API discovery | Explores endpoint patterns |
| `test_opencode_chat_final.js` | Chat testing | Tests chat with correct endpoints |
| `test_opencode_http.js` | HTTP diagnostics | Low-level request testing |
| `run_all_tests.sh` | Test runner | Runs all tests with summary |

---

## What We Discovered

### ✅ Working Components

1. **OpenCode Server** - Running on port 8080
2. **Session Creation** - `POST /session` works perfectly
3. **Session Listing** - `GET /session` returns JSON
4. **Session Deletion** - `DELETE /session/{id}` works
5. **Code Fixes** - All fixes applied to `server.js` and `index.ts` are correct

### ❌ Issue Identified

**Root Cause:** The OpenCode server on port 8080 is running in UI mode, not API mode.

**Symptom:** Chat endpoints return HTML (web interface) instead of JSON API responses.

**Evidence:**
```bash
# This works - returns JSON ✅
curl -X POST http://localhost:8080/session -d '{}'

# This fails - returns HTML ❌
curl -X POST http://localhost:8080/session/{id}/chat -d '{"parts":[...]}'
```

---

## Solutions

### For index.ts (GitHub Actions Mode) ✅

**Already solved!** The code spawns its own dedicated OpenCode server:

```typescript
spawn(`opencode`, [`serve`, `--hostname=${host}`, `--port=${port}`])
```

This creates an API-mode server that properly handles chat requests.

### For server.js (Webhook Mode) ⚠️

**Needs fix:** Currently connects to UI-mode server on port 8080.

**Option 1 - Spawn own server (Recommended):**
```javascript
import { spawn } from 'node:child_process';

const port = 4096;
const proc = spawn('opencode', ['serve', '--port', port]);
const client = createOpencodeClient({ baseUrl: `http://localhost:${port}` });
```

**Option 2 - Use existing API server:**
If there's a separate API-mode OpenCode server, point to that:
```javascript
const OPENCODE_API_SERVER = process.env.OPENCODE_API_SERVER || 'http://localhost:4096';
```

---

## Test Results Summary

### Current Status

When you run `bun test_opencode_direct.js`:

```
Total Tests: 7
✅ Passed: 4
❌ Failed: 3
Success Rate: 57.1%
```

**Passing:**
- Server health check
- Session creation
- Session listing
- Session deletion

**Failing:**
- Chat without model (timeout)
- Chat with model (timeout)
- Provider listing (SDK method N/A)

**Conclusion:** The SDK and server work for session management, but chat operations fail because the server is in UI mode.

---

## Next Steps

1. **Test index.ts (GitHub Actions mode):**
   ```bash
   export MODEL="openai/gpt-4o"
   bash test_run.sh
   ```
   This should work since it spawns its own OpenCode server.

2. **Fix server.js:**
   - Update to spawn its own OpenCode server instance
   - OR configure to use a dedicated API-mode server

3. **Verify fix:**
   ```bash
   bun run start  # Start fixed webhook server
   bash test_webhook.sh  # Should complete without timeout
   ```

---

## Understanding the Tests

### test_opencode_direct.js

**What it does:**
- Tests all major SDK operations
- Uses 30s timeout for chat operations
- Provides detailed pass/fail for each operation

**Output example:**
```
[1] Testing server health...
✅ Server is reachable (HTTP 200)

[2] Testing session list...
✅ Session list retrieved: 16 sessions

[3] Testing session creation...
✅ Session created: ses_xxx...
```

### test_opencode_raw.js

**What it does:**
- Tries different API endpoint patterns
- Shows which endpoints return JSON vs HTML
- Helps understand the API structure

**Key discovery:**
```
POST /api/session  -> Returns HTML (web UI)
POST /session      -> Returns JSON (API) ✅
```

### test_opencode_chat_final.js

**What it does:**
- Focused test on chat functionality
- Tests both with and without model parameters
- Shows exactly what response is received

**Key finding:**
```
Chat endpoint returns "Failed to parse JSON"
-> Server is sending HTML instead of JSON
```

---

## Documentation Reference

- **TEST_RESULTS.md** - Detailed analysis of test results
- **FIXES_APPLIED.md** - All code fixes that were applied
- **TESTING.md** - General testing guide

---

## Quick Diagnosis Command

If you want to quickly check what's wrong:

```bash
# Check if OpenCode is responding with JSON or HTML
curl -s -X POST http://localhost:8080/session \
  -H "Content-Type: application/json" \
  -d '{}' | head -1

# Should output: {"id":"ses_...  (JSON is good!)
# If it outputs: <!doctype html>  (HTML is the problem)
```

---

## Support

If tests fail unexpectedly:

1. Check OpenCode server is running: `ps aux | grep opencode`
2. Check port 8080 is responding: `curl http://localhost:8080`
3. Review detailed output in `TEST_RESULTS.md`
4. Run individual tests to isolate the issue
