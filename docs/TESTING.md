# Testing Guide for OpenCode GitHub Bridge

## Prerequisites

1. **Bun Runtime**: Already installed at `/home/github/.bun/bin/bun`
2. **OpenCode Server**: Should be running (detected at `http://localhost:8080`)
3. **Dependencies**: Run `bun install` in project directory

## Two Testing Methods

### Method 1: Test Webhook Server (Simple) ✅

This tests the standalone webhook server (`server.js`) that can be deployed separately.

#### Setup
```bash
# Install dependencies
bun install

# Start the server
bun run start
# or
node server.js
```

The server will listen on port **8081** (configured in `.env`)

#### Test the Webhook
```bash
# Use the provided test script
bash test_webhook.sh

# Or manually with curl
curl -X POST "http://localhost:8081/github/event" \
  -H "Content-Type: application/json" \
  -d '{
    "repository": "test-owner/test-repo",
    "issueNumber": 1,
    "comment": "/opencode run echo hello"
  }'
```

**Expected Response:**
```json
{"status":"accepted"}
```

**Current Status:** ✅ **FULLY WORKING!** All issues resolved.

**Fixed:** Chat timeout issue resolved by using the correct API endpoint (`/session/:id/message` instead of `/session/:id/chat`). See `FINAL_FIX.md` for details.

---

### Method 2: Test GitHub Actions Mode (Complex) ⚠️

This tests the main `index.ts` which runs as a GitHub Action.

#### Requirements
- OpenCode CLI must be installed and in PATH
- Valid GitHub token (PAT with repo scope)
- Mock event context

#### Setup
```bash
# Set required environment variables
export MODEL="openai/gpt-4o"
export MOCK_TOKEN="your_github_token_here"

# Run the test script
bash test_run.sh
```

**Current Status:** ✅ OpenCode CLI is available and PATH is configured in test_run.sh

---

## Test Scripts Overview

### Basic Tests

#### `test_webhook.sh`
- Tests the webhook server endpoint
- Sends a mock GitHub webhook event
- Quick validation of server responsiveness

#### `test_run.sh`
- Tests the full GitHub Actions workflow
- Requires OpenCode CLI (automatically adds to PATH)
- Simulates issue comment event

#### `test_sdk_connection.js`
- Basic SDK connectivity test
- Lists sessions and creates/deletes a test session
- Good for validating OpenCode server connection

#### `debug_chat.js`
- Tests direct chat functionality
- Creates session and sends a message
- Useful for debugging SDK interactions

### Advanced Diagnostic Tests

#### `test_opencode_direct.js` ⭐ **Recommended**
- Comprehensive 7-test suite
- Tests all SDK operations
- Identifies which operations work and which fail
- Run with: `bun test_opencode_direct.js`

#### `test_opencode_raw.js`
- API endpoint discovery tool
- Explores different URL patterns
- Useful for debugging API structure

#### `test_opencode_http.js`
- Low-level HTTP testing
- Bypasses SDK to test raw endpoints
- Helps diagnose protocol issues

#### `test_opencode_chat_final.js`
- Focused chat functionality test
- Uses correct endpoint paths
- Includes timeout handling

---

## Current Test Results

### ✅ Working
- Server starts successfully on port 8081
- Webhook endpoint accepts POST requests
- Session creation works
- SDK connection is functional

### ⚠️ Issues Found
1. **Chat timeout in server.js**: Missing `providerID` and `modelID` in chat request
2. **OpenCode CLI not in PATH**: Cannot test full GitHub Actions workflow
3. **Port 8081 was occupied**: Had to restart server (now resolved)

### 🔧 Fixes Applied
1. Added missing `isScheduleEvent()` function in `index.ts` (line 357)
2. Updated `debug_chat.js` to use correct port 8081
3. Killed stale server process occupying port 8081

---

## Quick Test Commands

```bash
# Test webhook server is running
curl http://localhost:8081/github/event

# Test OpenCode server is running
curl http://localhost:8080/

# Check if server is listening
lsof -i :8081

# View server logs (if running in background)
tail -f server_output.log

# Test SDK connection
bun run test_sdk_connection.js

# Send test webhook
bash test_webhook.sh
```

---

## Recommended Next Steps

1. **Fix server.js chat timeout** by adding model configuration
2. **Add error handling** for missing model configuration
3. **Add unit tests** using a testing framework
4. **Add integration tests** with mock OpenCode server
5. **Document deployment** process for production use

---

## Environment Variables Reference

### For server.js
- `PORT`: Server port (default: 8081)
- `OPENCODE_SERVER_URL`: OpenCode server URL (default: http://localhost:8080)
- `GITHUB_TOKEN`: GitHub PAT for posting comments

### For index.ts (GitHub Actions)
- `MODEL`: AI model in format `provider/model` (e.g., `openai/gpt-4o`)
- `AGENT`: Optional agent name
- `SHARE`: Enable session sharing (true/false)
- `TOKEN`: Optional GitHub token (bypasses OIDC)
- `MOCK_EVENT`: JSON event for local testing
- `MOCK_TOKEN`: Token for local testing
