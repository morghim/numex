# Remote Server Fix Needed

## Issue on GitHub

When commenting `/opencode plan <text>` on issues, the bot responds with:

```
✅ **OpenCode Result**

No response text
```

## Why This Happens

The remote server at `opencode-hook.numra-dev.com` is using **old code** that has the wrong API endpoint.

---

## The Problem

### Current Remote Code (❌ Broken)

The remote `server.js` likely has this around line 60-80:

```javascript
const chatResp = await withTimeout(
  client.session.chat({
    path: { id: sessionId },
    body: {
      providerID,
      modelID,
      parts: [{ type: 'text', text: prompt }]
    }
  }),
  60_000,
);
```

**Why it fails:**
- `client.session.chat()` calls `/session/:id/chat` endpoint
- This endpoint returns HTML (web UI) instead of JSON
- Result: Empty response → "No response text"

---

## The Fix

### Updated Code (✅ Working)

Replace the above with this (lines 69-90 in our fixed `server.js`):

```javascript
// Use the correct /session/:id/message endpoint
const messagePayload = {
  model: {
    providerID,
    modelID
  },
  parts: [{ type: 'text', text: prompt }]
};

const chatResp = await withTimeout(
  fetch(`${OPENCODE_SERVER}/session/${sessionId}/message`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(messagePayload)
  }).then(res => {
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${res.statusText}`);
    }
    return res.json();
  }),
  60_000,
);
```

**Why it works:**
- Calls correct `/session/:id/message` endpoint
- Returns proper JSON with AI response
- Result: Full AI response text ✅

---

## How to Deploy

### Option 1: Copy Fixed File (Fastest)

```bash
# From local machine
scp server.js user@opencode-hook.numra-dev.com:/path/to/opencode-bridge/

# On remote server
systemctl restart opencode-bridge
```

### Option 2: Git Pull (Cleanest)

```bash
# On remote server
cd /path/to/opencode-bridge
git pull origin main
systemctl restart opencode-bridge
```

### Option 3: Manual Edit (Most Control)

```bash
# On remote server
nano /path/to/opencode-bridge/server.js

# Find the client.session.chat() call (around line 70)
# Replace it with the fixed fetch() call shown above
# Save and exit

systemctl restart opencode-bridge
```

---

## After Deployment

### Test It

1. Comment on any issue:
   ```
   /opencode plan Write a simple hello world function
   ```

2. Wait 10-20 seconds

3. Bot should respond with:
   ```
   ✅ **OpenCode Result**

   Here's a plan to write a simple hello world function:

   1. Create a new file called `hello.js`
   2. Define a function named `helloWorld()`
   ... [actual AI response continues]
   ```

### Monitor Logs

```bash
tail -f /var/log/opencode-bridge/server.log

# Should show:
# Received response from OpenCode
# Result text length: 456  ← Should be > 0!
```

---

## Side-by-Side Comparison

| Aspect | Old Code (Remote) | New Code (Local) |
|--------|-------------------|------------------|
| Method | SDK `client.session.chat()` | Direct `fetch()` |
| Endpoint | `/session/:id/chat` ❌ | `/session/:id/message` ✅ |
| Request Body | `{ providerID, modelID, parts }` | `{ model: { providerID, modelID }, parts }` |
| Response | HTML (web UI) | JSON (API) |
| Result | "No response text" | Full AI response |
| Works? | ❌ No | ✅ Yes |

---

## Quick Test Without Deploy

To verify the fix works without deploying:

```bash
# Test local fixed version
cd /home/github/opencode-github-bridge
MODEL=anthropic/claude-3-5-sonnet-20241022 bun run start

# In another terminal, send test webhook
bash test_webhook.sh

# Check logs - should show actual response text
```

---

## Evidence

### Local Test (✅ Working)

```bash
$ bash test_webhook.sh
{"status":"accepted"}

$ tail -5 test_server.log
Creating session on http://localhost:8080...
Session created: ses_xxx...
Sending prompt: run: echo hello
Received response from OpenCode
Result text length: 16  ← Has actual text!
```

### Remote Test (❌ Broken)

From GitHub issue #135:
```
✅ **OpenCode Result**

No response text  ← Empty!
```

**URL:** https://github.com/morghim/numrh-platform/issues/135#issuecomment-3717137884

---

## Summary

**Problem:** Remote server uses wrong API endpoint → Empty responses

**Solution:** Deploy fixed `server.js` that uses correct endpoint

**Deployment Time:** 5 minutes

**Risk:** Low (can rollback easily)

**Impact:** HIGH - Fixes all bot responses

---

## Action Items

1. ✅ **Fixed code available** - In this repo's `server.js`
2. ⏳ **Needs deployment** - To remote server
3. ⏳ **Restart required** - After deployment
4. ⏳ **Test needed** - Post comment to verify

---

**File to Deploy:** `server.js`  
**Remote Server:** `opencode-hook.numra-dev.com`  
**After Deploy:** Restart service  
**Test:** Comment `/opencode plan test` on any issue  
**Expected:** Full AI response (not "No response text")

---

See `DEPLOYMENT_GUIDE.md` for detailed deployment instructions.
