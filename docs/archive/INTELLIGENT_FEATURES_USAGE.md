# How to Use Intelligent Features / كيفية استخدام الميزات الذكية

## Quick Start / البدء السريع

### 1. Review a Pull Request / مراجعة PR

**Option A: Comment on Issue**
```
Comment: "review pr #177"
```

**Option B: Open PR with Review Request**
```
PR Description: "Please review this PR"
→ System automatically reviews
```

**What happens:**
- ✅ Code analysis
- ✅ Bug detection
- ✅ Security check
- ✅ Suggestions posted
- ✅ Approval/rejection recommendation

### 2. Implement a Feature / تنفيذ ميزة

**Comment on Issue:**
```
"implement user authentication"
"add feature for email notifications"
"build feature for file upload"
```

**What happens:**
- ✅ Analyzes requirements
- ✅ Creates implementation plan
- ✅ Implements feature
- ✅ Posts progress updates

### 3. Fix Bugs / إصلاح الأخطاء

**Comment on Issue:**
```
"fix bug in login"
"fix issue with API"
"debug the error"
```

**What happens:**
- ✅ Detects bugs automatically
- ✅ Analyzes code
- ✅ Suggests fixes
- ✅ Can auto-fix simple bugs
- ✅ Posts fix details

## PR Event Handling / معالجة أحداث PR

### Automatic PR Review / مراجعة PR تلقائية

When PR is opened with:
- "please review" in description
- "review" keyword
- "@opencode" mention

System automatically:
1. Reviews code changes
2. Detects bugs
3. Checks security
4. Posts review comments

### Feature Implementation from PR / تنفيذ ميزة من PR

When PR description contains:
- "implement"
- "add feature"
- "build feature"

System:
1. Analyzes PR description
2. Extracts requirements
3. Implements feature
4. Updates PR with progress

## Intelligent Detection / الكشف الذكي

The system automatically detects:

### Review Requests:
- `review pr #123`
- `please review`
- `can you review`

### Implementation Requests:
- `implement X`
- `add feature Y`
- `build feature Z`

### Bug Fix Requests:
- `fix bug`
- `fix issue`
- `debug`

## Examples / أمثلة

### Example 1: Review PR
```
User: "review pr #177"
System: Reviews PR, posts feedback with bugs found, suggestions, and approval status
```

### Example 2: Implement Feature
```
User: "implement user registration"
System: Analyzes requirements, implements feature, posts updates
```

### Example 3: Fix Bug
```
User: "fix the login bug"
System: Detects bug, fixes it, explains what was wrong
```

## PR Review Features / ميزات مراجعة PR

### Code Analysis:
- ✅ File size checks
- ✅ Code complexity
- ✅ Best practices
- ✅ Architecture review

### Bug Detection:
- ✅ Null/undefined access
- ✅ Missing error handling
- ✅ Hardcoded credentials
- ✅ SQL injection risks
- ✅ Security vulnerabilities

### Security Checks:
- ✅ eval() usage
- ✅ innerHTML without sanitization
- ✅ XSS risks
- ✅ Authentication issues

## Configuration / الإعدادات

### Update Webhook Events:
```bash
# Update service file
sudo nano /etc/systemd/system/gh-webhook-forward.service

# Change events to:
--events="issues,issue_comment,pull_request,pull_request_review"

# Reload and restart
sudo systemctl daemon-reload
sudo systemctl restart gh-webhook-forward
```

## Best Practices / أفضل الممارسات

1. **Be Specific**: "review pr #177" is better than "review"
2. **Provide Context**: Include details in feature requests
3. **Check Results**: Review the system's suggestions
4. **Iterate**: Use feedback to improve

## Summary / الملخص

✅ **PR Review** - Automatic intelligent code review
✅ **Feature Implementation** - Smart feature development
✅ **Bug Detection** - Automatic bug finding and fixing
✅ **Code Analysis** - Quality and security checks
✅ **Smart Detection** - Automatic request recognition

The OpenCode Bridge is now an intelligent development assistant! 🚀
