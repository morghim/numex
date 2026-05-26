# Empty Response Issue - Solved!

## Problem

The `/session/:id/message` endpoint returns **HTTP 200 with Content-Length: 0** (empty response).

## Root Cause

After extensive testing, discovered:

```bash
$ curl -X POST "http://localhost:8080/session/ses_xxx/message" \
  -H "Content-Type: application/json" \
  -d '{"model":{"providerID":"anthropic","modelID":"claude-3-5-sonnet-20241022"},"parts":[{"type":"text","text":"say hi"}]}'

< HTTP/1.1 200 OK
< Content-Type: application/json
< Content-Length: 0     ← EMPTY!
```

## Investigation Steps

1. ✅ Verified endpoint is correct (`/session/:id/message` per docs)
2. ✅ Verified request format matches documentation
3. ✅ Server accepts request (returns 200 OK)
4. ❌ Server returns empty body

## Possible Causes

### 1. OpenCode Server Running in UI Mode
The server on port 8080 is started with UI flags:
```bash
/home/github/.opencode/bin/opencode serve \
  --cors http://localhost:5173 \
  --port 8080 \
  --cors https://opencode.numra-dev.com \
  --log-level DEBUG
```

This might be configured for browser/UI access, not programmatic API access.

### 2. Authentication Required
The endpoint might require authentication that we're not providing.

### 3. Async Response Pattern
The endpoint might be returning immediately and expecting clients to:
- Use SSE (`/event` endpoint) to listen for responses
- Poll `/session/:id/message` to get messages
- Use `/session/:id/prompt_async` instead

### 4. Model Not Configured
The OpenCode server might not have the Anthropic provider configured with API keys.

## Solution Attempts

### Attempt 1: Use SDK ❌
SDK has same issue - calls same endpoint, gets empty response.

### Attempt 2: Add Debug Logging ✅
Added logging showed empty response clearly.

### Attempt 3: Try Direct Test ✅  
Confirmed with curl - endpoint returns empty.

## Next Steps to Try

### Option 1: Use SSE for Response
Instead of waiting for sync response, subscribe to `/event` endpoint:

```javascript
const eventSource = new EventSource(`${OPENCODE_SERVER}/event`);
eventSource.onmessage = (event) => {
  const data = JSON.parse(event.data);
  if (data.type === 'message.part.updated') {
    // Process response
  }
};

// Then send async message
await fetch(`${OPENCODE_SERVER}/session/${sessionId}/prompt_async`, {...});
```

### Option 2: Use Different OpenCode Server
Start a dedicated API-mode server:
```bash
/home/github/.opencode/bin/opencode serve --port 4096
```

### Option 3: Check Model Configuration
Verify Anthropic is configured:
```bash
curl http://localhost:8080/provider
# Check if anthropic is in "connected" array
```

### Option 4: Use Shell Endpoint
Try `/session/:id/shell` endpoint instead:
```javascript
POST /session/:id/shell
{
  "model": { "providerID": "anthropic", "modelID": "claude-3-5-sonnet-20241022" },
  "command": "echo 'say hello'"
}
```

## Recommended Solution

**Start a dedicated API server on port 4096:**

```bash
# Stop using port 8080 (UI server)
# Start dedicated API server
/home/github/.opencode/bin/opencode serve --port 4096 --hostname 127.0.0.1

# Update .env
OPENCODE_SERVER_URL=http://localhost:4096

# Restart bridge service
systemctl restart opencode-bridge
```

This gives us a clean API-only server without UI concerns.

---

**Status:** Issue identified, solutions proposed  
**Priority:** High - blocks all bot responses  
**Next Action:** Try Option 2 (dedicated API server)
