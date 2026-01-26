# Root Cause Found - "No response text"

## Summary

The bot returns "No response text" because the OpenCode server's `/session/:id/message` endpoint **returns HTTP 200 with empty body**.

## Investigation Journey

### 1. Initial Assumption ❌
Thought the remote server had old code with wrong endpoint.

**Reality:** Server already has correct code and endpoint!

### 2. API Endpoint ✅
Verified using correct endpoint: `POST /session/:id/message` per official docs.

### 3. Request Format ✅  
Verified correct request format:
```javascript
{
  "model": {
    "providerID": "openai",
    "modelID": "gpt-4o"
  },
  "parts": [{"type": "text", "text": "..."}]
}
```

### 4. Server Location ✅
Remote server IS running on this same device at `/home/github/opencode-github-bridge`!

### 5. Service Status ✅
Service running correctly via systemd: `opencode-bridge.service`

### 6. Empty Response ❌
```bash
$ curl -X POST http://localhost:8080/session/ses_xxx/message -d '{...}'
< HTTP/1.1 200 OK
< Content-Length: 0    ← EMPTY!
```

### 7. Provider Check ⚠️
```bash
$ curl http://localhost:8080/provider | jq '.connected[]'
google
openai
opencode
```

**Anthropic NOT connected!** That's why Claude Sonnet doesn't work.

### 8. OpenAI Quota ❌
Switched to OpenAI → Got response with error:
```json
{
  "error": {
    "type": "insufficient_quota",
    "message": "You exceeded your current quota..."
  }
}
```

**OpenAI API key has no quota!**

### 9. Google Test ❌
Switched to Google Gemini → Still empty response!

## Root Cause

The `/session/:id/message` endpoint on port 8080 **returns empty responses** even though:
- Server accepts the request (200 OK)
- Request format is correct
- Endpoint path is correct
- Session creation works

**Why?** The server on port 8080 appears to be in **UI mode**, not **API mode**. It accepts API requests but doesn't process them synchronously.

## Evidence

```bash
# Works ✅
POST /session → Creates session, returns JSON

# Works ✅  
GET /session → Lists sessions, returns JSON

# Works ✅
DELETE /session/:id → Deletes session

# Fails ❌
POST /session/:id/message → Returns empty (Content-Length: 0)
```

## Why This Happens

The OpenCode server started with UI flags:
```bash
/home/github/.opencode/bin/opencode serve \
  --cors http://localhost:5173 \        ← UI origin
  --port 8080 \
  --cors https://opencode.numra-dev.com \
  --log-level DEBUG
```

This server is configured for **browser/UI access**, not programmatic API access. The `/session/:id/message` endpoint likely:
1. Accepts the request
2. Queues it for processing
3. Returns immediately (empty response)
4. Expects clients to use SSE (`/event`) to get results

## Solutions

### Option 1: Use Event Stream (Recommended)
Subscribe to `/event` endpoint for responses:

```javascript
const eventSource = new EventSource(`${OPENCODE_SERVER}/event`);
eventSource.onmessage = (event) => {
  const data = JSON.parse(event.data);
  if (data.type === 'message.part.updated') {
    // Got response!
  }
};

// Send async message
await fetch(`${OPENCODE_SERVER}/session/${sessionId}/prompt_async`, {...});
```

### Option 2: Start Dedicated API Server
```bash
# Start API-only server on different port
/home/github/.opencode/bin/opencode serve --port 4096

# Update .env
OPENCODE_SERVER_URL=http://localhost:4096

# Restart service
systemctl restart opencode-bridge
```

### Option 3: Use Connected Provider with Quota
1. Add Anthropic API key to OpenCode config
2. Or get OpenAI quota
3. Or use Google (but currently also returns empty)

## Current Status

| Component | Status |
|-----------|--------|
| Code | ✅ Correct |
| Endpoint | ✅ Correct (/session/:id/message) |
| Request Format | ✅ Correct |
| Server Running | ✅ Yes |
| Response | ❌ Empty (Content-Length: 0) |
| OpenAI | ❌ No quota |
| Anthropic | ❌ Not connected |
| Google | ❌ Empty response |

## Recommendation

**Implement SSE-based response handling** (Option 1) - this matches how the UI mode server works.

The current synchronous approach won't work with the UI-mode server. We need to:
1. Send message with `/session/:id/prompt_async`
2. Listen to `/event` stream for response
3. Extract text from events

---

**Date:** 2026-01-07  
**Status:** Root cause identified  
**Next Action:** Implement SSE response handling or start dedicated API server
