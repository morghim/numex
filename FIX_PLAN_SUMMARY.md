# Quick Fix Plan Summary / ملخص خطة الإصلاح السريع

## Problem / المشكلة
Agent workflow cannot consistently submit PR reviews via GitHub MCP, falling back to manual submission.

سير عمل الوكيل لا يمكنه إرسال مراجعات PR بشكل متسق عبر GitHub MCP، ويعود إلى الإرسال اليدوي.

---

## Root Cause / السبب الجذري
1. **No pre-flight check** - Agent starts without verifying MCP tools are available
2. **Tool name mismatches** - Prompt tool names may not match actual MCP tool names
3. **No diagnostics** - Hard to troubleshoot when MCP tools fail
4. **No verification command** - No way to check MCP availability before running agent

---

## Quick Wins (Do First) / الإصلاحات السريعة (افعلها أولاً)

### 1. Add Pre-flight MCP Check ⚡
**File:** `src/services/pr-reviewer-enhanced.ts`
- Check MCP tools available BEFORE spawning agent
- Fail fast with clear error if tools missing
- **Time:** 2-3 hours

### 2. Add Agent CLI Command ⚡
**File:** `src/cli/commands/agent.commands.ts`
- New command: `agent check-mcp`
- Lists available MCP tools
- Verifies required tools exist
- **Time:** 3-4 hours

### 3. Improve Error Messages ⚡
**File:** `src/webhook-server.ts`
- Show which tools were called (if any)
- Show which tools are missing
- Provide actionable recommendations
- **Time:** 2 hours

---

## Full Implementation Plan / خطة التنفيذ الكاملة

### Phase 1: Diagnostics (Week 1)
- ✅ MCP verification service
- ✅ Agent CLI command (`agent check-mcp`)
- ✅ Pre-flight check in PR reviewer

### Phase 2: Detection (Week 2)
- ✅ Tool name normalization
- ✅ Tool name mapping
- ✅ Enhanced logging

### Phase 3: Configuration (Week 3)
- ✅ MCP configuration validation
- ✅ Prompt improvements
- ✅ Documentation

### Phase 4: Testing (Week 4)
- ✅ Unit tests
- ✅ Integration tests
- ✅ Manual testing

---

## Success Metrics / مقاييس النجاح

- **Target:** 90%+ reviews submitted via MCP (not fallback)
- **Current:** ~10% (only 1 out of many attempts)
- **Improvement:** 9x increase in MCP submission rate

---

## Files to Modify / الملفات للتعديل

### New Files
- `src/services/mcp-verification.service.ts`
- `docs/MCP_CONFIGURATION.md`

### Modified Files
- `src/cli/commands/agent.commands.ts` - Add `check-mcp` command
- `src/services/pr-reviewer-enhanced.ts` - Add pre-flight check
- `src/services/cursor-agent.service.ts` - Improve tool detection
- `src/webhook-server.ts` - Better error messages
- `src/utils/prompt-github-mcp.ts` - Add tool verification step

---

## Start Here / ابدأ من هنا

1. **Read:** `PLAN_FIX_MCP_REVIEW_SUBMISSION.md` (full detailed plan)
2. **Start with:** Quick Wins section above
3. **Test:** Use `agent check-mcp` command after implementation
4. **Monitor:** Track MCP submission rate in production

---

## Estimated Timeline / الجدول الزمني المقدر

- **Quick Wins:** 1 week (7-9 hours total)
- **Full Implementation:** 4 weeks
- **Testing & Validation:** 1 week

**Total:** 5-6 weeks for complete solution

---

## Questions? / أسئلة؟

See full plan: `PLAN_FIX_MCP_REVIEW_SUBMISSION.md`
