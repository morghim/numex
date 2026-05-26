# MCP Tool Detection Fix / إصلاح اكتشاف أدوات MCP

## Problems Fixed / المشاكل التي تم إصلاحها

### Problem 1: False Positives / المشكلة 1: الإيجابيات الخاطئة
**Before:** System was detecting "cd", "bug_report.yml" as MCP tools
**After:** Only actual MCP tools are detected

**قبل:** كان النظام يكتشف "cd" و"bug_report.yml" كأدوات MCP
**بعد:** يتم اكتشاف أدوات MCP الحقيقية فقط

### Problem 2: No Validation / المشكلة 2: عدم التحقق
**Before:** Any `parsed.name` field was accepted as MCP tool
**After:** Names are validated to ensure they're actual MCP tools

**قبل:** أي حقل `parsed.name` كان يُقبل كأداة MCP
**بعد:** يتم التحقق من الأسماء للتأكد من أنها أدوات MCP حقيقية

### Problem 3: Permissive Regex / المشكلة 3: التعبير النمطي المتساهل
**Before:** `candidate.includes('_')` matched almost anything
**After:** Strict validation only accepts `mcp_` prefix or known patterns

**قبل:** `candidate.includes('_')` كان يطابق أي شيء تقريباً
**بعد:** التحقق الصارم يقبل فقط البادئة `mcp_` أو الأنماط المعروفة

---

## Changes Made / التغييرات المنفذة

### 1. Added `isValidMCPToolName()` Function
Validates tool names to ensure they're actual MCP tools:

```typescript
const isValidMCPToolName = (name: string): boolean => {
  // Must start with mcp_ to be an MCP tool
  if (name.startsWith('mcp_')) {
    return true;
  }
  
  // Known GitHub MCP tool patterns
  const knownGitHubMCPTools = [
    'github_',
    'pull_request',
    'pull_request_review_write',
    // ... etc
  ];
  
  // Filter out false positives (cd, file names, etc.)
  const falsePositives = ['cd', 'ls', '.yml', 'bug_report', ...];
  
  // Validation logic
}
```

### 2. Improved `extractToolName()` Function
- Collects all candidates first
- Validates each candidate
- Returns only valid MCP tool names
- No longer returns `parsed.name` directly without validation

### 3. Enhanced Detection Logic
- Validates tool names before adding to set
- Logs filtered false positives for debugging
- Better error messages with event details

---

## Testing / الاختبار

### Test 1: Verify False Positives Are Filtered

Run a PR review and check logs:

```bash
# Trigger a PR review
# Check logs for filtered messages
```

**Expected:** 
- ❌ No "cd" or "bug_report.yml" in MCP tool calls
- ✅ Only actual MCP tools are logged

### Test 2: Verify Real MCP Tools Are Detected

When agent uses GitHub MCP tools, check logs:

**Expected:**
- ✅ `mcp_github_pull_request_review_write` is detected
- ✅ `mcp_github_add_comment_to_pending_review` is detected
- ✅ Other GitHub MCP tools are detected

### Test 3: Verify PR Review Submission

Trigger a PR review and verify:

```bash
# In GitHub PR comment:
@numrh-saas /review
```

**Expected:**
- ✅ Agent calls `pull_request_review_write` MCP tool
- ✅ Review is submitted to GitHub
- ✅ Logs show: "✅ Agent is calling PR review MCP tool!"

---

## How to Test / كيفية الاختبار

### Step 1: Restart Services
```bash
# Restart webhook service to load new code
sudo systemctl restart cursur-webhook.service

# Or if running manually:
npm run webhook
```

### Step 2: Trigger PR Review
1. Go to a GitHub PR
2. Add comment: `@numrh-saas /review`
3. Monitor logs

### Step 3: Check Logs
```bash
# View webhook logs
tail -f webhook.log

# Or if using systemd:
sudo journalctl -u cursur-webhook.service -f
```

**Look for:**
- ✅ `🔧 [MCP Tool Call] mcp_github_pull_request_review_write`
- ✅ `✅ Agent is calling PR review MCP tool!`
- ❌ No false positives like "cd" or file names

---

## Expected Log Output / المخرجات المتوقعة

### Before Fix / قبل الإصلاح
```
🔧 [MCP Tool Call] cd
🔧 [MCP Tool Call] bug_report.yml
⚠️  Agent did NOT call pull_request_review_write MCP tool!
```

### After Fix / بعد الإصلاح
```
⚠️  [Filtered] Not an MCP tool: cd
⚠️  [Filtered] Not an MCP tool: bug_report.yml
🔧 [MCP Tool Call] mcp_github_pull_request_review_write
✅ Agent is calling PR review MCP tool!
```

---

## Validation Rules / قواعد التحقق

### Accepted MCP Tool Names / أسماء أدوات MCP المقبولة
- ✅ Must start with `mcp_` (e.g., `mcp_github_pull_request_review_write`)
- ✅ Known GitHub MCP patterns (e.g., `pull_request_review_write`)
- ✅ Tools containing: `github_`, `pull_request`, `get_file_contents`, etc.

### Filtered Out / ما يتم استبعاده
- ❌ Shell commands: `cd`, `ls`, `pwd`, etc.
- ❌ File names: `bug_report.yml`, `file.json`, etc.
- ❌ Generic names with underscores that aren't MCP tools
- ❌ Any name with file extension (unless starts with `mcp_`)

---

## Troubleshooting / استكشاف الأخطاء

### Issue: Still seeing false positives

**Check:**
1. Service restarted with new code?
2. Check logs for `[Filtered]` messages
3. Verify `isValidMCPToolName()` is being called

### Issue: Real MCP tools not detected

**Check:**
1. Tool name starts with `mcp_` or matches known patterns?
2. Check logs for extraction errors
3. Verify event structure matches expected format

### Issue: Agent not calling PR review tool

**This is separate from detection:**
- Detection fix only ensures we correctly identify tool calls
- If agent doesn't call the tool, check:
  - Prompt instructions are clear
  - Agent has MCP access
  - GitHub authentication is working

---

## Files Modified / الملفات المعدلة

- ✅ `src/services/cursor-agent.service.ts`
  - Added `isValidMCPToolName()` function
  - Improved `extractToolName()` function
  - Enhanced tool detection logic

---

## Status / الحالة

✅ **FIX APPLIED**

The MCP tool detection is now fixed:
- ✅ False positives filtered out
- ✅ Only real MCP tools detected
- ✅ Better logging for debugging

**Next:** Test with actual PR review to verify agent calls the tools correctly.
