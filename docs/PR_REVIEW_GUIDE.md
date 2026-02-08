# PR Review Workflow Guide / دليل مراجعة طلبات السحب

## Overview / نظرة عامة

The PR Review system performs comprehensive, line-by-line AI code reviews. It submits native GitHub reviews with inline comments, learns from feedback, and improves over time.

---

## Triggering a Review / بدء المراجعة

### Via Webhook Command (recommended)

Comment on any PR:
```
@numrh-saas /review
```

The bot responds immediately:
> 🔍 **PR review workflow started** — Review will run in the background.

### Via CLI

```bash
# Start review via Temporal workflow
npm run cli workflow start pr-review --repo owner/repo --pr 42 --workspace ./workspaces/my-project
```

---

## What the Review Covers / ما تغطيه المراجعة

The reviewer evaluates every changed file across four categories:

| Category | What it checks |
|----------|---------------|
| **Business Logic** | Correctness, edge cases, requirements coverage |
| **Code Quality** | Readability, duplication, naming, structure |
| **Security** | Injection risks, auth issues, data exposure, secrets |
| **Technical** | Performance, error handling, testing coverage |

### Review Output

The review is submitted as a **native GitHub review** with:
- **Inline comments** on specific lines of changed files
- **Overall verdict**: `APPROVE` or `REQUEST_CHANGES`
- **Summary comment** with key findings

---

## How the Workflow Runs / كيف يعمل سير العمل

```
1. Create PR checkout snapshot
2. Build learned context (auto-rules + skills + KB)
3. Inject learned context into review prompt
4. Agent analyzes every changed file
5. Generate inline review comments
6. Submit GitHub review (APPROVE / REQUEST_CHANGES)
7. Record feedback in learning loop (batch)
8. Cleanup snapshot
```

### Step-by-step:

1. **Snapshot creation** — A clean worktree is created from the PR branch so the agent can read all files
2. **Learned context injection** — The platform queries active auto-rules, matching auto-skills, and relevant KB entries, then injects them as a `## Learned Context` block in the review prompt
3. **Agent review** — The AI agent reads the diff and full file contents, then generates structured feedback
4. **GitHub submission** — Comments are posted as inline review comments on the exact lines, with an overall `APPROVE` or `REQUEST_CHANGES` verdict
5. **Learning loop recording** — All feedback items are batch-recorded for future rule generation

---

## Security Review / مراجعة أمنية

For a security-focused review:

```
@numrh-saas /security
```

This runs a separate review focused specifically on:
- SQL injection and XSS vulnerabilities
- Authentication and authorization issues
- Sensitive data exposure
- Dependency vulnerabilities
- Secret leakage

---

## Reviewing the Review / مراجعة المراجعة

After the review is submitted:

1. Go to the PR on GitHub
2. Click the **"Files changed"** tab
3. See inline comments from `numrh-saas` on specific lines
4. The **Conversation** tab shows the overall summary

If the bot submitted `REQUEST_CHANGES`:
- Fix the issues
- Push new commits
- Re-run: `@numrh-saas /review` (or `@numrh-saas /rerun`)

---

## How Learning Improves Reviews / كيف يحسن التعلم المراجعات

1. **Feedback recording** — Every review comment is stored with file path, category, and content
2. **Pattern detection** — When the same type of feedback appears 3+ times, an auto-rule is created
3. **Rule injection** — Next time the reviewer runs, auto-rules are injected into the prompt
4. **Result**: Over time, the reviewer catches project-specific issues it has seen before

**Example**: If the reviewer keeps flagging "missing error handling in API routes", after 3 occurrences an auto-rule is created. Future reviews will proactively check for this pattern.

View generated rules:
```bash
npm run cli learning rules --workspace ./workspaces/my-project
```

---

## Configuration / التكوين

| Variable | Default | Description |
|----------|---------|-------------|
| `MODEL` | `anthropic/claude-3-5-sonnet-20241022` | AI model for reviews |
| `GITHUB_REVIEW_TOKEN` | Falls back to `TOKEN` | Separate token for submitting reviews |
| `LEARNING_RULE_THRESHOLD` | `3` | Feedback occurrences before generating auto-rule |

---

## Tips / نصائح

- Run `/review` early and often — it catches issues before human reviewers
- Use `/security` for PRs touching auth, payments, or user data
- Check `learning rules` to see what the reviewer has learned about your codebase
- The reviewer works best with clear PR descriptions and linked issues

---

*Last Updated: February 2026*
