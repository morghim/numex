# GitHub MCP Tool Extraction Fix
# إصلاح استخراج أدوات GitHub MCP

## Problem / المشكلة

When agents submit PR reviews using GitHub MCP, the system was unable to extract the tool name from tool_call events, resulting in errors:

```
[MCP Tool Call] (unable to extract tool name from event)
Event type: tool_call, keys: type, subtype, call_id, tool_call, model_call_id, session_id, timestamp_ms
```

عندما يرسل الوكلاء مراجعات PR باستخدام GitHub MCP، كان النظام غير قادر على استخراج اسم الأداة من أحداث tool_call، مما أدى إلى أخطاء.

## Root Cause / السبب الجذري

The `extractToolName` function in `cursor-agent.service.ts` was only checking a limited set of possible locations for the tool name in the event structure. The actual event structure from Cursor's MCP implementation may have the tool name in different locations within the `tool_call` object.

كانت دالة `extractToolName` في `cursor-agent.service.ts` تتحقق فقط من مجموعة محدودة من المواقع المحتملة لاسم الأداة في بنية الحدث. قد يكون لبنية الحدث الفعلية من تطبيق MCP الخاص بـ Cursor اسم الأداة في مواقع مختلفة داخل كائن `tool_call`.

## Solution / الحل

Enhanced the `extractToolName` function to check multiple possible locations for the tool name:

تم تحسين دالة `extractToolName` للتحقق من مواقع محتملة متعددة لاسم الأداة:

### 1. Enhanced Tool Call Structure Detection

Now checks for tool names in:
- `tool_call.name` (standard)
- `tool_call.tool_name` (alternative)
- `tool_call.function` (common in MCP implementations)
- `tool_call.tool?.name` (nested structure)
- `tool_call.id` (if it starts with `mcp_`)

### 2. Enhanced Message Tool Calls Detection

Also checks:
- `message.tool_calls[0].name` (already existed)
- `message.tool_calls[0].function` (new)

### 3. Improved Error Logging

When tool name extraction fails, the system now logs:
- The actual structure of the `tool_call` object
- Which fields exist in `tool_call` (name, tool_name, function, tool, id)
- A sample of the event structure for debugging

## Code Changes / تغييرات الكود

### File: `src/services/cursor-agent.service.ts`

**Before:**
```typescript
if (parsed.tool_call?.name && typeof parsed.tool_call.name === 'string') {
  candidates.push(parsed.tool_call.name);
}
```

**After:**
```typescript
// tool_call object - check multiple possible structures
if (parsed.tool_call) {
  // Standard structure: tool_call.name
  if (parsed.tool_call.name && typeof parsed.tool_call.name === 'string') {
    candidates.push(parsed.tool_call.name);
  }
  // Alternative: tool_call.tool_name
  if (parsed.tool_call.tool_name && typeof parsed.tool_call.tool_name === 'string') {
    candidates.push(parsed.tool_call.tool_name);
  }
  // Alternative: tool_call.function (common in some MCP implementations)
  if (parsed.tool_call.function && typeof parsed.tool_call.function === 'string') {
    candidates.push(parsed.tool_call.function);
  }
  // Alternative: tool_call.tool?.name
  if (parsed.tool_call.tool?.name && typeof parsed.tool_call.tool.name === 'string') {
    candidates.push(parsed.tool_call.tool.name);
  }
  // Alternative: tool_call.id (if it's an MCP tool identifier)
  if (parsed.tool_call.id && typeof parsed.tool_call.id === 'string' && parsed.tool_call.id.startsWith('mcp_')) {
    candidates.push(parsed.tool_call.id);
  }
}
```

## How to Use GitHub MCP with Cursor Agents / كيفية استخدام GitHub MCP مع وكلاء Cursor

### 1. Prerequisites / المتطلبات

- Cursor with MCP servers configured
- GitHub MCP server enabled in Cursor settings
- GitHub authentication: `gh auth status`

### 2. Using GitHub MCP Tools / استخدام أدوات GitHub MCP

The system automatically enhances prompts with GitHub MCP instructions when reviewing PRs. Agents can use tools like:

يقوم النظام تلقائياً بتحسين المطالبات بتعليمات GitHub MCP عند مراجعة PRs. يمكن للوكلاء استخدام أدوات مثل:

- `mcp_github_pull_request_read` - Get PR details, diff, files, reviews
- `mcp_github_pull_request_review_write` - Submit PR reviews
- `mcp_github_add_comment_to_pending_review` - Add inline comments
- `mcp_github_get_file_contents` - Read repository files
- `mcp_github_search_code` - Search code patterns

### 3. Review Submission Workflow / سير عمل إرسال المراجعة

1. Agent receives prompt with GitHub MCP instructions
2. Agent uses MCP tools to gather PR information
3. Agent analyzes changes
4. Agent creates pending review: `mcp_github_pull_request_review_write(method: "create")`
5. Agent adds inline comments: `mcp_github_add_comment_to_pending_review(...)`
6. Agent submits review: `mcp_github_pull_request_review_write(method: "submit_pending", event: "APPROVE"|"REQUEST_CHANGES"|"COMMENT")`

### 4. Tool Call Detection / اكتشاف استدعاءات الأدوات

The system now properly detects tool calls in various event structures:

```typescript
// Detected tool call formats:
{
  type: "tool_call",
  tool_call: {
    name: "mcp_github_pull_request_review_write"  // ✅ Detected
  }
}

{
  type: "tool_call",
  tool_call: {
    function: "mcp_github_pull_request_review_write"  // ✅ Now detected
  }
}

{
  type: "tool_call",
  tool_call: {
    tool_name: "mcp_github_pull_request_review_write"  // ✅ Now detected
  }
}
```

## Testing / الاختبار

After the fix, tool calls should be properly detected and logged:

```
🔧 [MCP Tool Call] mcp_github_pull_request_review_write
✅ Agent is calling PR review MCP tool!
```

If extraction still fails, enhanced logging will show:

```
🔧 [MCP Tool Call] (unable to extract tool name from event)
   Event type: tool_call, keys: type, subtype, call_id, tool_call, ...
   tool_call structure: { ... }
   Event sample: {
     "type": "tool_call",
     "tool_call": {
       "keys": ["name", "id"],
       "hasName": true,
       "hasFunction": false,
       ...
     }
   }
```

## Related Documentation / وثائق ذات صلة

- [Using GitHub MCP with Cursor](./GITHUB_MCP_WITH_CURSOR.md) - Complete guide
- [Enhanced PR Review with GitHub MCP](./ENHANCED_PR_REVIEW_WITH_GITHUB_MCP.md) - PR review details
- [MCP Tool Detection Fix](./MCP_TOOL_DETECTION_FIX.md) - Previous detection improvements

## Summary / الملخص

**Key Improvements:**
1. ✅ Enhanced tool name extraction from multiple possible locations
2. ✅ Support for `function` field (common in MCP implementations)
3. ✅ Better error logging with actual event structure
4. ✅ More robust detection of GitHub MCP tool calls

**التحسينات الرئيسية:**
1. ✅ تحسين استخراج اسم الأداة من مواقع محتملة متعددة
2. ✅ دعم حقل `function` (شائع في تطبيقات MCP)
3. ✅ تسجيل أخطاء أفضل مع بنية الحدث الفعلية
4. ✅ اكتشاف أكثر قوة لاستدعاءات أدوات GitHub MCP
