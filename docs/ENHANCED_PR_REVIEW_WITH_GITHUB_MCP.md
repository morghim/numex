# Enhanced PR Review with GitHub MCP
# مراجعة PR المحسّنة باستخدام GitHub MCP

## Overview / نظرة عامة

The enhanced PR review system uses an AI agent with GitHub MCP (Model Context Protocol) to perform comprehensive code reviews covering business logic, code quality, security, and technical aspects.

نظام مراجعة PR المحسّن يستخدم وكيل ذكي مع GitHub MCP لإجراء مراجعات شاملة تغطي منطق الأعمال، جودة الكود، الأمان، والجوانب التقنية.

## Features / الميزات

### Comprehensive Review Coverage / تغطية شاملة للمراجعة

1. **Business Logic Review** / مراجعة منطق الأعمال
   - Verifies correct feature implementation
   - Checks edge case handling
   - Validates alignment with requirements

2. **Code Quality Review** / مراجعة جودة الكود
   - Code style and consistency
   - Structure and organization
   - Maintainability assessment
   - Documentation review

3. **Security Review** / مراجعة الأمان
   - Vulnerability scanning
   - Input validation checks
   - Authentication/authorization review
   - Security best practices

4. **Technical Review** / المراجعة التقنية
   - Performance implications
   - Error handling
   - Resource management
   - Breaking changes assessment

## Architecture / البنية المعمارية

### Components / المكونات

1. **GitHub MCP Instructions Utility** (`src/utils/prompt-github-mcp.ts`)
   - Provides instructions for agent on how to use GitHub MCP tools
   - Defines review requirements and process
   - Guides agent through comprehensive review workflow

2. **Enhanced PR Reviewer Service** (`src/services/pr-reviewer-enhanced.ts`)
   - Uses AI agent to perform reviews
   - Integrates with GitHub MCP for data gathering
   - Parses agent response into structured review format

3. **Updated Webhook Handler** (`src/webhook-server.ts`)
   - Updated `/review` command to use enhanced reviewer
   - Falls back to basic reviewer on errors
   - Handles review submission with appropriate events

### GitHub MCP Tools Used / أدوات GitHub MCP المستخدمة

The agent uses the following GitHub MCP tools:

1. **`get_pull_request`** - Get full PR details
2. **`list_pull_request_files`** - Get all changed files
3. **`get_file_contents`** - Read file contents for context
4. **`search_code`** - Find related code patterns
5. **`get_pull_request_diff`** - Analyze line-by-line changes
6. **`pull_request_review_write`** - Submit review
7. **`add_comment_to_pending_review`** - Add inline comments

## Usage / الاستخدام

### Triggering Enhanced Review / تشغيل المراجعة المحسّنة

The enhanced review is automatically used when the `/review` command is triggered on a PR:

```
@numrh-saas /review
```

### Review Process / عملية المراجعة

1. **Information Gathering** / جمع المعلومات
   - Agent uses GitHub MCP to get PR details
   - Lists all changed files
   - Reads relevant files for context
   - Searches for related code patterns

2. **Analysis** / التحليل
   - Reviews each change category
   - Identifies issues by severity
   - Provides specific feedback

3. **Review Submission** / إرسال المراجعة
   - Creates structured review body
   - Adds inline comments on specific lines
   - Submits with appropriate event (APPROVE/REQUEST_CHANGES/COMMENT)

## Review Output Format / تنسيق مخرجات المراجعة

The review includes:

```markdown
## Comprehensive PR Review

### Summary
[Overall assessment]

### Business Logic Review
[Business logic findings]

### Code Quality Review
[Code quality findings]

### Security Review
[Security findings]

### Technical Review
[Technical findings]

### Recommendations
[Prioritized recommendations]
```

## Error Handling / معالجة الأخطاء

If the enhanced review fails, the system automatically falls back to the basic PR reviewer to ensure reviews are always completed.

إذا فشلت المراجعة المحسّنة، يعود النظام تلقائياً إلى مراجع PR الأساسي لضمان إكمال المراجعات دائماً.

## Configuration / الإعدادات

### Timeout / المهلة الزمنية

The enhanced review uses a 15-minute timeout to allow for comprehensive analysis:

```typescript
timeout: 15 * 60 * 1000 // 15 minutes
```

### Review Events / أحداث المراجعة

- **APPROVE**: When no critical issues are found
- **REQUEST_CHANGES**: When issues require fixes
- **COMMENT**: For informational reviews

## Benefits / الفوائد

1. **Comprehensive Coverage** / تغطية شاملة
   - Reviews all aspects of code changes
   - Identifies issues across multiple categories

2. **Context-Aware** / واعي بالسياق
   - Uses GitHub MCP to gather full context
   - Analyzes related code patterns

3. **Actionable Feedback** / ملاحظات قابلة للتنفيذ
   - Provides specific line-by-line comments
   - Suggests concrete improvements

4. **Automated** / تلقائي
   - No manual intervention required
   - Consistent review quality

## Future Enhancements / التحسينات المستقبلية

Potential improvements:

1. Custom review templates
2. Integration with CI/CD checks
3. Review history and learning
4. Team-specific review rules
5. Automated fix suggestions

## Files Modified / الملفات المعدلة

1. `src/utils/prompt-github-mcp.ts` - New file
2. `src/services/pr-reviewer-enhanced.ts` - New file
3. `src/services/github.ts` - Added `submitPRReview` method
4. `src/webhook-server.ts` - Updated `/review` handler
