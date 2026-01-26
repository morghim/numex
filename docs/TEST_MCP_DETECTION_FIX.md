# Test MCP Tool Detection Fix / اختبار إصلاح اكتشاف أدوات MCP

## Quick Test Guide / دليل الاختبار السريع

### Step 1: Restart Service / الخطوة 1: إعادة تشغيل الخدمة

The service needs to be restarted to load the new code with the fix:

```bash
# Restart webhook service
sudo systemctl restart cursur-webhook.service

# Verify it's running
sudo systemctl status cursur-webhook.service

# Or check logs immediately
sudo journalctl -u cursur-webhook.service -f
```

### Step 2: Find a PR to Review / الخطوة 2: العثور على PR للمراجعة

You need a Pull Request to test. Options:

**Option A: Use existing PR**
- Go to: https://github.com/morghim/numrh-platform/pulls
- Find an open PR (e.g., PR #268 was used before)

**Option B: Create test PR**
- Create a simple PR with some code changes
- Make sure it's open and ready for review

### Step 3: Trigger Review / الخطوة 3: تشغيل المراجعة

1. Go to the PR on GitHub
2. Add a comment:
   ```
   @numrh-saas /review
   ```
3. Wait for the agent to process

### Step 4: Monitor Logs / الخطوة 4: مراقبة السجلات

**Option A: Use the test script**
```bash
cd /home/github/opencode-github-bridge
./scripts/test-mcp-detection.sh webhook.log
```

**Option B: Monitor directly**
```bash
# View webhook logs
tail -f webhook.log

# Or systemd logs
sudo journalctl -u cursur-webhook.service -f
```

**Option C: Filter for MCP events**
```bash
tail -f webhook.log | grep -E "MCP Tool Call|Filtered|PR review"
```

---

## What to Look For / ما يجب البحث عنه

### ✅ Good Signs / علامات جيدة

1. **No False Positives:**
   ```
   ⚠️  [Filtered] Not an MCP tool: cd
   ⚠️  [Filtered] Not an MCP tool: bug_report.yml
   ```
   These should appear if the system tries to detect non-MCP tools.

2. **Real MCP Tools Detected:**
   ```
   🔧 [MCP Tool Call] mcp_github_pull_request_review_write
   🔧 [MCP Tool Call] mcp_github_get_pull_request
   🔧 [MCP Tool Call] mcp_github_get_file_contents
   ```

3. **PR Review Tool Called:**
   ```
   ✅ Agent is calling PR review MCP tool!
   ```

4. **Review Submitted:**
   ```
   ✅ Comprehensive review submitted (APPROVE/COMMENT/REQUEST_CHANGES)
   Submitted by agent via GitHub MCP
   ```

### ❌ Bad Signs / علامات سيئة

1. **False Positives Still Detected:**
   ```
   🔧 [MCP Tool Call] cd
   🔧 [MCP Tool Call] bug_report.yml
   ```
   This means the fix didn't work.

2. **Review Not Submitted:**
   ```
   ⚠️  Agent did NOT call pull_request_review_write MCP tool!
   ⚠️  This means the review was not submitted via MCP.
   ```
   This could mean:
   - Agent didn't call the tool (prompt issue)
   - Tool detection failed (fix issue)
   - MCP not available (config issue)

3. **Fallback Used:**
   ```
   Submitted via fallback mechanism.
   ```
   This means agent didn't submit, but system submitted for it.

---

## Expected Log Flow / التدفق المتوقع للسجلات

### Successful Review / مراجعة ناجحة

```
[timestamp] 📥 Received comment event for morghim/numrh-platform#268
[timestamp] ✅ Processing comment from: your-username
[timestamp] 🤖 Using enhanced review agent with GitHub MCP for PR #268
[timestamp] 🔧 [MCP Tool Call] mcp_github_get_pull_request
[timestamp] 🔧 [MCP Tool Call] mcp_github_list_pull_request_files
[timestamp] 🔧 [MCP Tool Call] mcp_github_get_file_contents
[timestamp] 🔧 [MCP Tool Call] mcp_github_pull_request_review_write
[timestamp] ✅ Agent is calling PR review MCP tool!
[timestamp] ✅ Comprehensive review submitted (APPROVE)
[timestamp] Submitted by agent via GitHub MCP
```

### With False Positives Filtered / مع تصفية الإيجابيات الخاطئة

```
[timestamp] 🔧 [MCP Tool Call] (unable to extract tool name from event)
[timestamp]    Event type: message, keys: type, message, timestamp
[timestamp] ⚠️  [Filtered] Not an MCP tool: cd
[timestamp] ⚠️  [Filtered] Not an MCP tool: bug_report.yml
[timestamp] 🔧 [MCP Tool Call] mcp_github_pull_request_review_write
[timestamp] ✅ Agent is calling PR review MCP tool!
```

---

## Troubleshooting / استكشاف الأخطاء

### Issue: Service won't restart

```bash
# Check if service exists
systemctl list-units | grep cursur-webhook

# Check service status
sudo systemctl status cursur-webhook.service

# Check for errors
sudo journalctl -u cursur-webhook.service -n 50
```

### Issue: No logs appearing

```bash
# Check log file location
ls -la webhook.log

# Check if service is writing to log
sudo journalctl -u cursur-webhook.service | tail -20

# Check service is actually running
ps aux | grep webhook
```

### Issue: Agent not calling MCP tools

This is separate from detection. Check:
1. MCP is configured in Cursor
2. GitHub MCP server is available
3. Agent has access to MCP tools
4. Prompt includes MCP instructions

### Issue: Still seeing false positives

1. Verify service restarted with new code:
   ```bash
   # Check when service started
   systemctl show cursur-webhook.service -p ActiveEnterTimestamp
   
   # Restart again to be sure
   sudo systemctl restart cursur-webhook.service
   ```

2. Verify code changes are in place:
   ```bash
   grep -n "isValidMCPToolName" src/services/cursor-agent.service.ts
   ```

3. Check logs for filtered messages:
   ```bash
   grep "\[Filtered\]" webhook.log
   ```

---

## Verification Checklist / قائمة التحقق

After running a test review, verify:

- [ ] Service restarted successfully
- [ ] Review was triggered (comment added)
- [ ] Logs show agent started
- [ ] No false positives (cd, file names) in MCP tool calls
- [ ] Real MCP tools are detected (mcp_github_*)
- [ ] PR review tool is called (pull_request_review_write)
- [ ] Review appears on GitHub PR
- [ ] Logs show "Submitted by agent via GitHub MCP" (not fallback)

---

## Test Results Template / قالب نتائج الاختبار

```
## Test Results

**Date:** [timestamp]
**PR:** [repo]#[pr-number]
**Reviewer:** numrh-saas

### Detection Results
- [ ] False positives filtered: YES/NO
- [ ] Real MCP tools detected: YES/NO
- [ ] PR review tool called: YES/NO

### Submission Results
- [ ] Review submitted: YES/NO
- [ ] Submission method: Agent MCP / Fallback / Failed
- [ ] Review visible on GitHub: YES/NO

### Issues Found
[List any issues or unexpected behavior]

### Conclusion
[Overall test result: PASS/FAIL]
```

---

## Next Steps / الخطوات التالية

After successful test:

1. ✅ Fix is working - MCP tool detection is accurate
2. Monitor production usage
3. If issues found, check:
   - Agent prompt instructions
   - MCP server configuration
   - GitHub authentication

---

## Files Modified / الملفات المعدلة

- ✅ `src/services/cursor-agent.service.ts`
  - Added `isValidMCPToolName()` validation
  - Improved `extractToolName()` function
  - Enhanced detection logic

- ✅ `scripts/test-mcp-detection.sh`
  - Test script for monitoring

- ✅ `docs/MCP_TOOL_DETECTION_FIX.md`
  - Documentation of the fix

- ✅ `docs/TEST_MCP_DETECTION_FIX.md`
  - This test guide
