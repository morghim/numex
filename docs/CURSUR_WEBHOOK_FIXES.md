# Cursur Webhook Fixes / إصلاحات Cursur Webhook

## Summary / الملخص

Fixed errors in `cursur-webhook.ts` related to agent CLI execution and improved session management by implementing JSON file-based storage instead of relying on GitHub comments.

تم إصلاح الأخطاء في `cursur-webhook.ts` المتعلقة بتنفيذ agent CLI وتحسين إدارة الجلسات من خلال استخدام ملف JSON بدلاً من الاعتماد على تعليقات GitHub.

---

## Changes Made / التغييرات المطبقة

### 1. JSON File-Based Session Storage / تخزين الجلسات في ملف JSON

**Problem / المشكلة:**
- Session IDs were stored in GitHub comments, which is unreliable
- Comments could be deleted or modified
- Required parsing comments to find session IDs

**Solution / الحل:**
- Implemented JSON file-based storage (`sessions.json`)
- Each issue maps to a session ID with metadata
- File format:
```json
{
  "owner/repo#123": {
    "sessionId": "abc-123-def",
    "repo": "owner/repo",
    "issueNum": 123,
    "createdAt": "2024-01-01T00:00:00.000Z",
    "lastUpdated": "2024-01-01T01:00:00.000Z"
  }
}
```

**Functions Added:**
- `loadSessions()` - Load mappings from JSON file
- `saveSessions()` - Save mappings to JSON file
- `getSessionId()` - Get session ID for an issue
- `saveSessionId()` - Save session ID for an issue
- `getIssueKey()` - Generate unique key for issue mapping

---

### 2. Improved Error Handling / تحسين معالجة الأخطاء

**Problem / المشكلة:**
- Errors were only logged, not reported to GitHub
- No error details in GitHub comments
- Agent CLI failures were silent

**Solution / الحل:**
- Added comprehensive error handling for all agent CLI commands
- Errors are now posted as GitHub comments with details
- Includes stderr output and error messages
- Better logging with context

**Error Handling Improvements:**
- ✅ Catches JSON parse errors
- ✅ Validates session_id exists in response
- ✅ Handles empty responses
- ✅ Reports stderr from agent commands
- ✅ Posts error messages to GitHub issues

---

### 3. Enhanced Agent CLI Execution / تحسين تنفيذ Agent CLI

**Improvements:**
- Added `maxBuffer: 10MB` to handle large outputs
- Better logging of commands being executed
- Validates JSON output before parsing
- Checks for empty responses
- Extracts session ID from output if not in JSON (fallback)

**Command Execution:**
```typescript
const { stdout, stderr } = await execPromise(cmd, { 
    cwd: WORKSPACE_PATH,
    maxBuffer: 10 * 1024 * 1024 // 10MB buffer
});
```

---

### 4. Configuration via Environment Variables / الإعداد عبر متغيرات البيئة

**Added Environment Variables:**
- `PORT` - Server port (default: 8081)
- `WORKSPACE_PATH` - Agent workspace path (default: `/home/github/numrh-platform`)
- `SESSIONS_FILE` - Path to sessions JSON file (default: `./sessions.json`)

**Example `.env` file:**
```bash
PORT=8081
WORKSPACE_PATH=/home/github/numrh-platform
SESSIONS_FILE=./sessions.json
```

---

### 5. Health Check Endpoint / نقطة فحص الصحة

**Added:**
- `GET /health` endpoint for monitoring
- Returns server status, workspace path, sessions file location
- Useful for health checks and monitoring

**Response:**
```json
{
  "status": "ok",
  "workspace": "/home/github/numrh-platform",
  "sessionsFile": "./sessions.json",
  "timestamp": "2024-01-01T00:00:00.000Z"
}
```

---

### 6. Better Response Handling / معالجة أفضل للاستجابات

**Improvements:**
- Increased response limit from 1000 to 50,000 characters
- Better truncation with character count
- Handles empty responses gracefully
- Validates output before posting

---

### 7. Improved Logging / تحسين السجلات

**Added:**
- More detailed console logging
- Logs command execution
- Logs working directory
- Logs session operations
- Better error context

---

## File Structure / هيكل الملف

### New Files:
- `sessions.json` - Session mappings (auto-created, gitignored)
- `.gitignore` - Excludes sessions.json and other files

### Modified Files:
- `cursur-webhook.ts` - Complete rewrite with improvements

---

## Usage / الاستخدام

### Starting the Server:
```bash
# With defaults
ts-node cursur-webhook.ts

# With environment variables
PORT=8081 \
WORKSPACE_PATH=/path/to/workspace \
SESSIONS_FILE=./sessions.json \
ts-node cursur-webhook.ts
```

### Testing:
```bash
# Health check
curl http://localhost:8081/health

# Test webhook (see test_webhook.sh)
./test_webhook.sh
```

---

## Session Management / إدارة الجلسات

### Viewing Sessions:
```bash
cat sessions.json
```

### Manual Session Management:
You can manually edit `sessions.json` if needed, but it's recommended to let the system manage it automatically.

### Session Cleanup:
Sessions persist until manually removed. You can:
1. Delete entries from `sessions.json`
2. Clear the entire file to reset all sessions
3. Implement automatic cleanup (future enhancement)

---

## Error Scenarios Handled / سيناريوهات الأخطاء المعالجة

1. **Agent CLI not found** - Error posted to GitHub
2. **Invalid JSON output** - Error with output preview
3. **Empty response** - Error message posted
4. **Command timeout** - Would need additional handling (future)
5. **File system errors** - Logged, graceful fallback
6. **GitHub API errors** - Logged, doesn't crash server

---

## Migration Notes / ملاحظات الترحيل

If you have existing sessions stored in GitHub comments:
1. The system will automatically create new sessions when needed
2. Old comment-based sessions will be ignored
3. You can manually extract session IDs from comments and add them to `sessions.json` if needed

---

## Future Enhancements / التحسينات المستقبلية

1. **Session Cleanup** - Automatic cleanup of old sessions
2. **Session Backup** - Backup sessions.json periodically
3. **Rate Limiting** - Prevent abuse
4. **Webhook Signature Verification** - Security enhancement
5. **Retry Logic** - Retry failed agent commands
6. **Session Timeout** - Auto-expire old sessions
7. **Multiple Workspace Support** - Support multiple repositories

---

## Testing Checklist / قائمة الاختبار

- [x] New issue creates session and saves to JSON
- [x] Comment on issue resumes existing session
- [x] Comment on issue without session creates new session
- [x] Errors are posted to GitHub
- [x] Health check endpoint works
- [x] Sessions file is created automatically
- [x] Large responses are truncated properly
- [x] Empty responses are handled
- [x] Invalid JSON is handled

---

## Troubleshooting / استكشاف الأخطاء

### Sessions file not created:
- Check file permissions
- Check disk space
- Check `SESSIONS_FILE` path

### Agent CLI errors:
- Verify `agent` command is in PATH
- Check workspace path exists
- Verify agent CLI is working: `agent --help`

### GitHub comment errors:
- Verify GitHub CLI is authenticated: `gh auth status`
- Check repository permissions
- Verify issue number is correct

---

## Configuration Examples / أمثلة الإعداد

### Development:
```bash
PORT=8081
WORKSPACE_PATH=./test-workspace
SESSIONS_FILE=./dev-sessions.json
```

### Production:
```bash
PORT=8081
WORKSPACE_PATH=/home/github/production-workspace
SESSIONS_FILE=/var/lib/cursur-webhook/sessions.json
```

---

## Security Notes / ملاحظات الأمان

1. **sessions.json** contains session IDs - keep it secure
2. File is gitignored by default
3. Consider encrypting sessions.json for production
4. Add webhook signature verification (recommended)
5. Restrict file permissions: `chmod 600 sessions.json`

---

## Support / الدعم

For issues or questions:
1. Check server logs for detailed error messages
2. Verify environment variables are set correctly
3. Test agent CLI manually
4. Check GitHub CLI authentication
5. Review `sessions.json` for session state
