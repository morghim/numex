# Learning Loop Guide / دليل حلقة التعلم

## Overview / نظرة عامة

The Learning Loop is an automatic improvement system that observes how agents work, detects repeating patterns, and generates **auto-skills** and **auto-rules** to make future tasks faster and more accurate.

```
Task completed → Pattern detected → Threshold reached → Auto-skill/rule generated
   ↓                                                          ↓
Feedback recorded → Repeated feedback → Auto-rule generated   ↓
                                                              ↓
                                          Injected into agent prompts
```

---

## How It Works / كيف يعمل

### 1. Pattern Detection / اكتشاف الأنماط

Every time a task completes, the Learning Loop analyzes:
- Task title and description keywords
- File types and directories touched
- Agent used and outcome

When the same pattern appears **3+ times** (configurable via `LEARNING_PATTERN_THRESHOLD`), the system auto-generates a **skill** with instructions based on how similar tasks were solved.

### 2. Review Feedback Rules / قواعد ملاحظات المراجعة

During PR reviews, the system records feedback per file and category. When the same feedback appears **3+ times** (configurable via `LEARNING_RULE_THRESHOLD`), an **auto-rule** is created so agents avoid the same mistake in future reviews.

### 3. Prompt Context Injection / حقن السياق في الأوامر

Before any agent runs, the platform:
1. Loads active **auto-rules** for the project
2. Finds relevant **auto-skills** matching the task keywords
3. Queries the **knowledge base** for related entries
4. Injects all of this as a `## Learned Context` block into the agent prompt

This means agents improve **automatically** without manual skill editing.

---

## Configuration / التكوين

Add these to your `.env` file:

```bash
# Embedding model for semantic search (fastembed model name)
EMBEDDING_MODEL=BGESmallEN

# Number of repeated task patterns before auto-generating a skill
LEARNING_PATTERN_THRESHOLD=3

# Number of repeated review feedback items before auto-generating a rule
LEARNING_RULE_THRESHOLD=3
```

| Variable | Default | Description |
|----------|---------|-------------|
| `EMBEDDING_MODEL` | `BGESmallEN` | Local embedding model for semantic KB search |
| `LEARNING_PATTERN_THRESHOLD` | `3` | Min pattern occurrences to generate a skill |
| `LEARNING_RULE_THRESHOLD` | `3` | Min feedback occurrences to generate a rule |

---

## CLI Commands / أوامر CLI

All learning commands use the `learning` (alias: `learn`) command group.

### View Detected Patterns

```bash
# Show all detected task patterns
npm run cli learning patterns --workspace ./workspaces/my-project

# Output as JSON
npm run cli learning patterns --workspace ./workspaces/my-project --json
```

**Example output:**
```
Task Patterns
┌────────────────┬─────────────┬──────────────────────┬────────────────────────────┬────────────┐
│ ID             │ Occurrences │ Keywords             │ Last Task                  │ Updated    │
├────────────────┼─────────────┼──────────────────────┼────────────────────────────┼────────────┤
│ abc123def4...  │ 5           │ fix, auth, login     │ Fix login token refresh    │ 2026-02-01 │
│ 789xyz012a...  │ 3           │ api, endpoint, crud  │ Add user profile endpoint  │ 2026-01-28 │
└────────────────┴─────────────┴──────────────────────┴────────────────────────────┴────────────┘
```

### View Auto-Generated Skills

```bash
# List auto-skills with effectiveness scores
npm run cli learning skills --workspace ./workspaces/my-project

# JSON output
npm run cli learning skills --workspace ./workspaces/my-project --json
```

**Example output:**
```
Auto-Generated Skills
┌────────────────┬──────────────────────┬────────┬─────────┬──────────────┬────────────┐
│ ID             │ Name                 │ Status │ Applied │ Success Rate │ Created    │
├────────────────┼──────────────────────┼────────┼─────────┼──────────────┼────────────┤
│ sk-abc123...   │ auth-fix-pattern     │ active │ 8       │ 87%          │ 2026-01-15 │
│ sk-def456...   │ api-crud-pattern     │ active │ 4       │ 75%          │ 2026-01-20 │
│ sk-ghi789...   │ test-setup-pattern   │ draft  │ 0       │ N/A          │ 2026-02-05 │
└────────────────┴──────────────────────┴────────┴─────────┴──────────────┴────────────┘
```

### View Auto-Generated Rules

```bash
# List auto-rules
npm run cli learning rules --workspace ./workspaces/my-project

# Filter by project ID
npm run cli learning rules --workspace ./workspaces/my-project --project-id my-project

# JSON output
npm run cli learning rules --workspace ./workspaces/my-project --json
```

**Example output:**
```
Auto-Generated Rules
┌────────────────┬────────────────────────┬─────────┬─────────────┬────────┬──────────┐
│ ID             │ Name                   │ Type    │ Occurrences │ Status │ Scope    │
├────────────────┼────────────────────────┼─────────┼─────────────┼────────┼──────────┤
│ rl-abc123...   │ missing-error-handling │ review  │ 5           │ active │ project  │
│ rl-def456...   │ unused-imports         │ review  │ 3           │ active │ project  │
└────────────────┴────────────────────────┴─────────┴─────────────┴────────┴──────────┘
```

### View Learning Statistics

```bash
# Summary statistics
npm run cli learning stats --workspace ./workspaces/my-project

# JSON output
npm run cli learning stats --workspace ./workspaces/my-project --json
```

**Example output:**
```
Learning Loop Statistics
  Task Patterns Detected:     12
  Auto-Skills Generated:      5 (3 active)
  Auto-Rules Generated:       8 (6 active)
  Total Skill Applications:   27
  Average Effectiveness:      82%
```

### Manage Skill Status

```bash
# Change a skill's status
npm run cli learning skill-status <skill-id> <status> --workspace ./workspaces/my-project

# Statuses: draft, active, disabled, archived
npm run cli learning skill-status sk-abc123 disabled --workspace ./workspaces/my-project
```

---

## REST API / واجهة برمجة التطبيقات

All endpoints require authentication (`Authorization: Bearer <token>`).

### GET `/api/learning/skills`
List auto-generated skills.

```bash
curl -H "Authorization: Bearer $TOKEN" \
  "http://localhost:3001/api/learning/skills?workspacePath=/path/to/workspace"
```

### GET `/api/learning/rules`
List auto-generated rules.

```bash
curl -H "Authorization: Bearer $TOKEN" \
  "http://localhost:3001/api/learning/rules?workspacePath=/path/to/workspace&projectId=my-project"
```

### GET `/api/learning/patterns`
List detected task patterns.

```bash
curl -H "Authorization: Bearer $TOKEN" \
  "http://localhost:3001/api/learning/patterns?workspacePath=/path/to/workspace"
```

### GET `/api/learning/stats`
Get learning loop summary statistics.

```bash
curl -H "Authorization: Bearer $TOKEN" \
  "http://localhost:3001/api/learning/stats?workspacePath=/path/to/workspace"
```

### PATCH `/api/learning/skills/:id/status`
Manually change skill status.

```bash
curl -X PATCH -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"status": "disabled", "workspacePath": "/path/to/workspace"}' \
  "http://localhost:3001/api/learning/skills/sk-abc123/status"
```

### PATCH `/api/learning/rules/:id/status`
Manually change rule status (accepts `draft` or `active`).

```bash
curl -X PATCH -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"status": "active", "workspacePath": "/path/to/workspace"}' \
  "http://localhost:3001/api/learning/rules/rl-def456/status"
```

---

## Database Schema / مخطط قاعدة البيانات

The learning loop uses these tables (created by `010_learning_loop.sql`):

| Table | Purpose |
|-------|---------|
| `task_patterns` | Detected repeating task patterns with keywords |
| `auto_skills` | Auto-generated skills from patterns |
| `auto_rules` | Auto-generated rules from review feedback |
| `skill_applications` | Tracks when/where skills were applied |
| `review_feedback` | Records PR review feedback for rule generation |

Performance indexes are added by `011_performance_indexes.sql`.

---

## Best Practices / أفضل الممارسات

1. **Let it learn** — Run 5-10 tasks before expecting useful auto-skills
2. **Review auto-skills** — Check generated skills via `learning skills` and disable any that are unhelpful
3. **Lower thresholds for small projects** — Set `LEARNING_PATTERN_THRESHOLD=2` for faster learning
4. **Monitor effectiveness** — Use `learning stats` to track how well auto-skills perform
5. **Combine with manual skills** — Auto-skills complement (not replace) your `.opencode/skills/` files

---

*Last Updated: February 2026*
