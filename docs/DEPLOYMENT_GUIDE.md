# Deployment Guide - Fixing "No response text" Issue

## Problem

When the bot comments on GitHub issues, it shows:
```
✅ **OpenCode Result**

No response text
```

## Root Cause

The remote webhook server at `opencode-hook.numra-dev.com` is likely still using the **old code** that has one of these issues:

1. ❌ Using wrong API endpoint: `/session/:id/chat` instead of `/session/:id/message`
2. ❌ Using old SDK method: `client.session.chat()` instead of direct HTTP fetch
3. ❌ Wrong request body format
4. ❌ Missing MODEL environment variable

## Solution

Deploy the **fixed version** of `server.js` to the remote server.

---

## Quick Fix

### Step 1: Update Remote Server Code

Copy the fixed `server.js` to the remote server:

```bash
# On your local machine
scp server.js user@opencode-hook.numra-dev.com:/path/to/opencode-bridge/

# Or use git
cd /path/to/opencode-bridge
git pull origin main
```

### Step 2: Set MODEL Environment Variable

On the remote server:

```bash
# Add to .env file
echo "MODEL=anthropic/claude-3-5-sonnet-20241022" >> .env

# Or set in system environment
export MODEL=anthropic/claude-3-5-sonnet-20241022
```

### Step 3: Restart the Server

```bash
# Stop old server
pkill -f "node server.js" || pkill -f "bun server.js"

# Start new server
MODEL=anthropic/claude-3-5-sonnet-20241022 bun run start

# Or use systemd
systemctl restart opencode-bridge
```

---

## Verification

### Test the Remote Webhook

```bash
curl -X POST "https://opencode-hook.numra-dev.com/github/event" \
  -H "Content-Type: application/json" \
  -H "CF-Access-Client-Id: $OPENCODE_CLIENT_ID" \
  -H "CF-Access-Client-Secret: $OPENCODE_CLIENT_SECRET" \
  -d '{
    "repository": "morghim/numrh-platform",
    "issueNumber": 135,
    "comment": "/opencode plan test deployment"
  }'
```

**Expected Response:**
- Should take 10-20 seconds
- Bot should comment with actual AI response text
- NOT "No response text"

---

## Key Changes in Fixed server.js

### Old Code (❌ Broken)

```javascript
const chatResp = await client.session.chat({
  path: { id: sessionId },
  body: {
    providerID,
    modelID,
    parts: [{ type: 'text', text: prompt }]
  }
});
```

**Problems:**
- Uses wrong endpoint via SDK
- SDK calls `/session/:id/chat` which returns HTML
- Response times out or returns nothing

### New Code (✅ Fixed)

```javascript
const messagePayload = {
  model: {
    providerID,
    modelID
  },
  parts: [{ type: 'text', text: prompt }]
};

const chatResp = await fetch(`${OPENCODE_SERVER}/session/${sessionId}/message`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(messagePayload)
}).then(res => {
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${res.statusText}`);
  }
  return res.json();
});
```

**Improvements:**
- Uses correct `/session/:id/message` endpoint
- Proper request body format with `model` object
- Direct HTTP call bypasses SDK issues
- Returns actual AI response

---

## Step-by-Step Deployment

### 1. Backup Current Code

```bash
# On remote server
cd /path/to/opencode-bridge
cp server.js server.js.backup.$(date +%Y%m%d)
```

### 2. Deploy Fixed Code

**Option A: Direct Copy**
```bash
# Copy from this repo
scp server.js user@remote:/path/to/opencode-bridge/
```

**Option B: Git Pull**
```bash
# On remote server
cd /path/to/opencode-bridge
git pull origin main
```

**Option C: Manual Update**
```bash
# On remote server, edit server.js
nano server.js

# Replace the chat request section (around lines 69-90)
# with the fixed version from this file
```

### 3. Configure Environment

Create or update `.env` on remote server:

```bash
# .env
PORT=8081
OPENCODE_SERVER_URL=http://localhost:8080
GITHUB_TOKEN=your_github_token_here
MODEL=anthropic/claude-3-5-sonnet-20241022
```

### 4. Install Dependencies (if needed)

```bash
cd /path/to/opencode-bridge
bun install
# or
npm install
```

### 5. Restart Service

**Using systemd:**
```bash
sudo systemctl restart opencode-bridge
sudo systemctl status opencode-bridge
```

**Using PM2:**
```bash
pm2 restart opencode-bridge
pm2 logs opencode-bridge
```

**Manual:**
```bash
pkill -f "server.js"
MODEL=anthropic/claude-3-5-sonnet-20241022 bun run start &
```

### 6. Monitor Logs

```bash
tail -f /path/to/opencode-bridge/logs/server.log

# Or with systemd
journalctl -u opencode-bridge -f
```

---

## Testing After Deployment

### 1. Comment on GitHub Issue

Post this comment on any issue:
```
/opencode plan Create a simple hello world function
```

### 2. Expected Result

Within 10-20 seconds, the bot should respond with:
```
✅ **OpenCode Result**

Here's a plan for creating a simple hello world function:

1. Create a new file `hello.js`
2. Define a function that returns "Hello, World!"
3. Export the function
4. Add basic error handling
5. Write unit tests

[Detailed plan continues...]
```

### 3. Check Logs

On remote server:
```bash
tail -f logs/server.log
```

**Should show:**
```
OpenCode GitHub Bridge listening on :8081
Creating session on http://localhost:8080...
Session created: ses_xxx...
Sending prompt: plan: Create a simple hello world function
Received response from OpenCode
Result text length: 450
```

**Should NOT show:**
- Timeout errors
- "No response text"
- Empty responses

---

## Troubleshooting

### Issue: Still Getting "No response text"

**Check 1: MODEL is set**
```bash
echo $MODEL
# Should output: anthropic/claude-3-5-sonnet-20241022
```

**Check 2: OpenCode server is accessible**
```bash
curl http://localhost:8080/global/health
# Should return: {"healthy":true,"version":"1.1.4"}
```

**Check 3: Code is updated**
```bash
grep "fetch.*message" server.js
# Should find the new fetch call to /message endpoint
```

**Check 4: Server restarted**
```bash
ps aux | grep server.js
# Check start time is recent
```

### Issue: Bot doesn't respond at all

**Check workflow logs:**
```bash
# On GitHub
gh run list --limit 5
gh run view <run-id> --log
```

**Check webhook delivery:**
- Go to GitHub repo settings
- Webhooks section
- Check recent deliveries
- Look for 200 OK responses

### Issue: Timeout errors

**Increase timeout in server.js:**
```javascript
// Line 89: Increase from 60000 to 120000
const chatResp = await withTimeout(
  fetch(...),
  120_000,  // 2 minutes instead of 1
);
```

---

## Verification Checklist

Before considering deployment complete:

- [ ] ✅ Fixed `server.js` deployed to remote
- [ ] ✅ MODEL environment variable set
- [ ] ✅ Server restarted successfully
- [ ] ✅ Server logs show "listening on :8081"
- [ ] ✅ OpenCode server health check passes
- [ ] ✅ Test comment posted on GitHub
- [ ] ✅ Bot responds with actual AI text (not "No response text")
- [ ] ✅ Response quality is good
- [ ] ✅ No errors in logs

---

## Rollback Plan

If deployment causes issues:

```bash
# Stop new server
pkill -f "server.js"

# Restore backup
cp server.js.backup.YYYYMMDD server.js

# Restart with old code
bun run start
```

---

## Files to Deploy

Required files on remote server:
```
opencode-bridge/
├── server.js          # ⭐ Main file - MUST be updated
├── package.json       # Dependencies
├── .env              # Configuration (MODEL=...)
└── node_modules/     # Dependencies (run bun install)
```

---

## Environment Variables

Ensure these are set on remote server:

```bash
# Required
MODEL=anthropic/claude-3-5-sonnet-20241022
OPENCODE_SERVER_URL=http://localhost:8080

# Optional
PORT=8081
GITHUB_TOKEN=ghp_...
```

---

## Success Indicators

✅ **Deployment Successful When:**

1. Server starts without errors
2. Logs show "OpenCode GitHub Bridge listening on :8081"
3. Test comment triggers workflow
4. Bot responds within 20 seconds
5. Response contains actual AI-generated text
6. No "No response text" messages
7. Logs show "Result text length: XXX" with XXX > 0

---

## Support

If issues persist after deployment:

1. Check `FINAL_FIX.md` for technical details
2. Review `TEST_RESULTS.md` for API structure
3. Run local tests: `bun test_correct_api.js`
4. Compare local vs remote behavior

---

## Quick Commands Reference

```bash
# Deploy
scp server.js user@remote:/path/to/bridge/

# Set model
export MODEL=anthropic/claude-3-5-sonnet-20241022

# Restart
systemctl restart opencode-bridge

# Test
curl https://opencode-hook.numra-dev.com/github/event -d '{...}'

# Monitor
tail -f logs/server.log

# Verify
bash verify_fix.sh
```

---

**Status:** Ready for Deployment  
**Priority:** High - Fixes empty responses  
**Estimated Time:** 10-15 minutes  
**Risk Level:** Low (easy rollback)
