# Cursor MCP Tool Extraction Fix
# إصلاح استخراج أدوات MCP في Cursor

## Problem / المشكلة

The system was unable to extract tool names from Cursor MCP tool_call events because Cursor uses a different structure where the tool name is a **KEY** in the `tool_call` object, not a property.

كان النظام غير قادر على استخراج أسماء الأدوات من أحداث tool_call الخاصة بـ Cursor MCP لأن Cursor يستخدم بنية مختلفة حيث يكون اسم الأداة **مفتاحاً** في كائن `tool_call` وليس خاصية.

### Actual Structure from Cursor / البنية الفعلية من Cursor

```json
{
  "type": "tool_call",
  "subtype": "started",
  "tool_call": {
    "listMcpResourcesToolCall": {
      "args": {
        "server": "github"
      }
    }
  }
}
```

**Key Point:** The tool name `listMcpResourcesToolCall` is a **KEY** of the `tool_call` object, not a nested property like `tool_call.name`.

**النقطة الرئيسية:** اسم الأداة `listMcpResourcesToolCall` هو **مفتاح** في كائن `tool_call` وليس خاصية متداخلة مثل `tool_call.name`.

### Previous Code / الكود السابق

The code was only checking for properties like:
- `tool_call.name`
- `tool_call.tool_name`
- `tool_call.function`

But **not** checking if the tool name was a key in the object.

كان الكود يتحقق فقط من الخصائص مثل:
- `tool_call.name`
- `tool_call.tool_name`
- `tool_call.function`

ولكنه **لم يتحقق** من كون اسم الأداة مفتاحاً في الكائن.

## Solution / الحل

### 1. Extract Tool Name from Object Keys / استخراج اسم الأداة من مفاتيح الكائن

Added logic to extract tool names from the keys of `tool_call` when it's structured as an object with the tool name as a key:

تمت إضافة منطق لاستخراج أسماء الأدوات من مفاتيح `tool_call` عندما يكون منظمًا ككائن مع اسم الأداة كمفتاح:

```typescript
// Cursor MCP structure: tool name is a KEY of tool_call object
// Example: { "tool_call": { "listMcpResourcesToolCall": { "args": {...} } } }
if (typeof parsed.tool_call === 'object' && 
    !Array.isArray(parsed.tool_call) && 
    parsed.tool_call !== null &&
    !parsed.tool_call.name && 
    !parsed.tool_call.tool_name && 
    !parsed.tool_call.function) {
  const toolCallKeys = Object.keys(parsed.tool_call);
  
  if (toolCallKeys.length > 0) {
    // Try each key as a potential tool name
    for (const key of toolCallKeys) {
      candidates.push(key);
      // Also try normalized version (camelCase to snake_case)
      const normalized = normalizeToolName(key);
      if (normalized !== key) {
        candidates.push(normalized);
      }
    }
  }
}
```

### 2. Enhanced Validation for CamelCase Tool Names / تحسين التحقق من أسماء الأدوات بصيغة camelCase

Updated `isValidMCPToolName()` to recognize camelCase tool names that end with "ToolCall":

تم تحديث `isValidMCPToolName()` للتعرف على أسماء الأدوات بصيغة camelCase التي تنتهي بـ "ToolCall":

```typescript
// Cursor MCP structure: camelCase tool names ending with "ToolCall"
// e.g., "listMcpResourcesToolCall", "getGithubFileContentsToolCall"
if (name.endsWith('ToolCall') || name.includes('ToolCall')) {
  const lowerName = name.toLowerCase();
  if (lowerName.includes('mcp') || 
      lowerName.includes('github') || 
      lowerName.includes('tool') ||
      lowerName.includes('resource') ||
      lowerName.includes('pull') ||
      lowerName.includes('request') ||
      lowerName.includes('review') ||
      lowerName.includes('file') ||
      lowerName.includes('search')) {
    return true;
  }
}
```

## How It Works / كيف يعمل

1. **First**, the code checks standard structures (name, tool_name, function, etc.)
2. **Then**, if none of those exist, it extracts keys from `tool_call` object
3. **Each key** is added as a candidate tool name
4. **Validation** checks if the key is a valid MCP tool name (supports camelCase with "ToolCall" suffix)
5. **Returns** the first valid tool name found

1. **أولاً**، يتحقق الكود من البنى القياسية (name, tool_name, function، إلخ)
2. **ثم**، إذا لم تكن أي من هذه موجودة، يستخرج المفاتيح من كائن `tool_call`
3. **كل مفتاح** يُضاف كاسم أداة محتمل
4. **التحقق** يتحقق من كون المفتاح اسم أداة MCP صالح (يدعم camelCase مع لاحقة "ToolCall")
5. **يعيد** أول اسم أداة صالح تم العثور عليه

## Example / مثال

### Before Fix / قبل الإصلاح

```
🔧 [MCP Tool Call] (unable to extract tool name from event)
   Event type: tool_call, keys: type, subtype, call_id, tool_call, ...
   tool_call structure: {
     "listMcpResourcesToolCall": {
       "args": {
         "server": "github"
       }
     }
   }
```

### After Fix / بعد الإصلاح

```
🔧 [MCP Tool Call] listMcpResourcesToolCall
✅ Tool name extracted successfully from Cursor MCP event
```

## Supported Structures / البنى المدعومة

The fix now supports **all** of these structures:

يدعم الإصلاح الآن **جميع** هذه البنى:

1. ✅ `tool_call.name` - Standard structure
2. ✅ `tool_call.tool_name` - Alternative structure
3. ✅ `tool_call.function` - Common in MCP implementations
4. ✅ `tool_call.tool?.name` - Nested structure
5. ✅ `tool_call.id` - If it starts with `mcp_`
6. ✅ **`tool_call[key]`** - **NEW: Cursor structure with tool name as key** ⭐

## Testing / الاختبار

To test the fix:

لاختبار الإصلاح:

1. Trigger a Cursor agent that uses MCP tools
2. Check the logs for successful tool name extraction
3. Verify that camelCase tool names like `listMcpResourcesToolCall` are detected

1. قم بتشغيل وكيل Cursor يستخدم أدوات MCP
2. تحقق من السجلات لاستخراج اسم الأداة بنجاح
3. تحقق من اكتشاف أسماء الأدوات بصيغة camelCase مثل `listMcpResourcesToolCall`

## Related Documentation / وثائق ذات صلة

- [GitHub MCP Tool Extraction Fix](./GITHUB_MCP_TOOL_EXTRACTION_FIX.md) - Previous extraction improvements
- [Using GitHub MCP with Cursor](./GITHUB_MCP_WITH_CURSOR.md) - Complete guide
- [MCP Tool Detection Fix](./MCP_TOOL_DETECTION_FIX.md) - Validation improvements

## Summary / الملخص

**Key Improvements:**
1. ✅ Extract tool names from object keys (Cursor's structure)
2. ✅ Support for camelCase tool names ending with "ToolCall"
3. ✅ Normalize camelCase to snake_case for compatibility
4. ✅ Maintains backward compatibility with all existing structures

**التحسينات الرئيسية:**
1. ✅ استخراج أسماء الأدوات من مفاتيح الكائن (بنية Cursor)
2. ✅ دعم أسماء الأدوات بصيغة camelCase التي تنتهي بـ "ToolCall"
3. ✅ تحويل camelCase إلى snake_case للتوافق
4. ✅ الحفاظ على التوافق مع جميع البنى الموجودة
