#!/usr/bin/env python3
"""Fix the prompt to add explicit submission instructions"""

file_path = 'src/services/pr-reviewer-enhanced.ts'

with open(file_path, 'r', encoding='utf-8') as f:
    lines = f.readlines()

# Find and replace line 227 (index 226)
for i, line in enumerate(lines):
    if i == 226 and 'Begin your comprehensive line-by-line review now' in line:
        lines[i] = '''    prompt += `\\n\\n## ⚠️ CRITICAL FINAL STEP - MANDATORY SUBMISSION ⚠️

**YOUR TASK IS NOT COMPLETE UNTIL YOU SUBMIT THE REVIEW VIA GITHUB MCP**

### Step-by-Step Submission Checklist:

1. ✅ Gather PR information using GitHub MCP tools
2. ✅ Review all changed lines
3. ✅ Create inline comments for issues found
4. ✅ **MUST CREATE PENDING REVIEW**: Call \\`pull_request_review_write\\` with method "create"
5. ✅ **MUST ADD INLINE COMMENTS**: For each issue, call \\`add_comment_to_pending_review\\`
6. ✅ **MUST SUBMIT REVIEW**: Call \\`pull_request_review_write\\` with method "submit_pending" with:
   - \\`body\\`: Your full review body (markdown)
   - \\`event\\`: "APPROVE", "REQUEST_CHANGES", or "COMMENT"
7. ✅ **VERIFY SUBMISSION**: Only after you have successfully submitted the review via GitHub MCP, you may finish

### ⚠️ WARNING:
- **DO NOT** finish your response until you have submitted the review
- **DO NOT** just return JSON data - the review MUST be submitted via GitHub MCP
- **The webhook server will NOT submit for you** - if you don't submit, the review will be lost
- **Your task is FAILED if you don't submit the review**

Begin your comprehensive line-by-line review now. Remember: You MUST submit the review via GitHub MCP before finishing.`;
'''
        break

with open(file_path, 'w', encoding='utf-8') as f:
    f.writelines(lines)

print("✅ Fix applied successfully!")
