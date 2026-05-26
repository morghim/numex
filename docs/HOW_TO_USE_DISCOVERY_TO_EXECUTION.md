# How to Use: Discovery-to-Execution Flow

This guide explains how to use the **discovery-to-execution** features: discuss in an issue, create a plan, validate it, and create GitHub issues/tasks from the plan — then run execution on them.

---

## What you can do

| Step | What happens |
|------|----------------|
| **1. Discussion** | Ask questions in issue comments; the bot replies (Q&A). Optional. |
| **2. Proceed to plan** | You run `/proceed-to-plan` (or CLI) when you’re ready. A plan is generated and posted. |
| **3. Validate** | The plan is validated. You can approve or reject with `/approve-plan` or `/reject-plan`. |
| **4. Create issues** | When approved, sub-issues are created from the plan and linked to the parent issue. |
| **5. Execute** | You run existing commands (e.g. `/fix`, `/implement`) on the new issues as usual. |

---

## Using from GitHub (webhook)

### 1. Discussion (optional)

- Comment on the issue with **plain text** (no slash command).
- If discussion Q&A is enabled, the bot will reply to your comment.
- Repeat until you’re ready to create a plan.

### 2. Start planning

In a comment, run:

```text
@numrh-saas /proceed-to-plan
```

You can add focus instructions, for example:

```text
@numrh-saas /proceed-to-plan focus on API and tests
```

- The planning workflow runs (same as `/plan`).
- A “Planning started” comment appears, then the plan is posted when it’s ready.

### 3. Approve or reject the plan

After the plan is posted:

- **Approve** (allow creating sub-issues from the plan):

  ```text
  @numrh-saas /approve-plan
  ```

- **Reject** (do not create sub-issues):

  ```text
  @numrh-saas /reject-plan
  ```

If you don’t approve or reject, the system will apply a timeout (e.g. 24 hours) and then behave according to configuration (e.g. skip creating issues and post a message explaining how to approve later).

### 4. Create issues from the plan

- If you **approved**, sub-issues are created automatically when the workflow continues (when that feature is enabled).
- If creation was skipped (e.g. timeout), you can approve later with `@numrh-saas /approve-plan`, then create issues from the CLI (see below).

### 5. Run work on the new issues

Use the new issues as usual: run `/fix`, `/implement`, `/continue`, etc. on each issue.

---

## Using from the CLI

Useful when you’re not triggering from a GitHub comment (e.g. automation or after a timeout).

### Start an epic and add it to the backlog (open discussion)

Create a new epic issue, add it to the backlog, and post a comment to open discussion:

- **Command:** `backlog epic --title "Epic: ..."`
- **Optional:** `--body "..."`, `--workspace <path>`, `--repo <owner/repo>`, `--no-comment` (skip the discussion opener comment)
- **`--start-discuss`** — After creating the epic, run agent-led discussion and post the result. You can add **`--multi-agent`** and **`--post-final`** (or **`--no-post-final`** to post each agent turn).

Then open the issue on GitHub to discuss; when ready, run **workflow discovery** for that issue number to generate the plan.

### Run agent-led discussion (CLI only)

Run an agent-led discussion for an epic/issue. The agent considers scope, risks, and alternatives and returns a summary. By default the result is also posted as a comment on the issue.

```bash
npx tsx src/cli/index.ts workflow discuss --issue ISSUE_NUMBER [--workspace <path>]
```

- **Repo:** Omitted when your workspace has a project with a GitHub repo configured; otherwise pass `--repo owner/repo`.
- **`--multi-agent`** — Use multiple role-based agents (e.g. planner, reviewer) in sequence; a final summary is produced. Roles can be overridden with env `DISCUSSION_AGENT_TYPES=planner,reviewer`.
- **`--post-final`** (default) — Post only the final discussion summary. Use **`--no-post-final`** in multi-agent mode to post each agent turn as a separate comment.
- **`--no-post`** — Only print the result; do not post it to the issue.
- **`--workspace <path>`** — Use a specific project workspace (repo is then taken from that project when possible).

### Start the discovery flow (same as /proceed-to-plan)

```bash
npx tsx src/cli/index.ts workflow discovery --repo owner/repo --issue ISSUE_NUMBER
```

With a specific workspace:

```bash
npx tsx src/cli/index.ts workflow discovery --repo owner/repo --issue 42 --workspace /path/to/project
```

- Replace `owner/repo` with your GitHub repo (e.g. `myorg/myrepo`).
- Replace `ISSUE_NUMBER` with the parent issue number.
- This starts the same planning workflow as `@numrh-saas /proceed-to-plan`. After the plan is ready, approve on GitHub with `@numrh-saas /approve-plan` (or reject with `/reject-plan`).

Help:

```bash
npx tsx src/cli/index.ts workflow discovery --help
```

### Create issues from the plan (after approval)

If the plan was approved (or you approve later) and sub-issues were not created yet (e.g. timeout), run:

```bash
npx tsx src/cli/index.ts workflow create-issues-from-plan --repo owner/repo --issue ISSUE_NUMBER
```

Optional workspace:

```bash
npx tsx src/cli/index.ts workflow create-issues-from-plan --repo owner/repo --issue 42 --workspace /path/to/project
```

---

## Quick reference

| Action | Webhook (comment) | CLI |
|--------|--------------------|-----|
| Start epic + add to backlog + open discussion | — | `backlog epic --title "Epic: ..."` |
| Run agent-led discussion | — | `workflow discuss --repo <repo> --issue <num>` (use `--no-post` to skip posting to issue) |
| Discuss / Q&A | Plain comment (no command) | — |
| Start planning | `@numrh-saas /proceed-to-plan` | `workflow discovery --repo <repo> --issue <num>` |
| Approve plan | `@numrh-saas /approve-plan` | — |
| Reject plan | `@numrh-saas /reject-plan` | — |
| Create issues from plan | Automatic after approve (or see CLI) | `workflow create-issues-from-plan --repo <repo> --issue <num>` |

---

## For administrators

These environment variables control the behavior (all optional; defaults are described in [ISSUE_90_DISCOVERY_TO_EXECUTION.md](ISSUE_90_DISCOVERY_TO_EXECUTION.md)):

| Variable | Effect |
|----------|--------|
| `ENABLE_DISCUSSION_QA` | Set to `false` to disable Q&A on non-command comments. |
| `ENABLE_CREATE_ISSUES_FROM_PLAN` | Set to `false` to never create GitHub issues from the plan. |
| `PLAN_VALIDATION_TIMEOUT_MS` | How long to wait for human approval (default 24h). |
| `PLAN_VALIDATION_SKIP_IF_TIMEOUT` | `approve` / `reject` / `skip-create` when timeout is reached (default `skip-create`). |
| `PROCEED_TO_PLAN_LABEL` | If set, this label is added to the issue when `/proceed-to-plan` is used. |
| `DISCUSSION_AGENT_TYPE` | If set, this agent type is used for Q&A (e.g. `discussion`, `qa`). |

---

## More information

- **All webhook commands:** [WEBHOOK_COMMANDS.md](WEBHOOK_COMMANDS.md) — includes `/plan`, `/proceed-to-plan`, `/approve-plan`, `/reject-plan`.
- **Design and behavior:** [ISSUE_90_DISCOVERY_TO_EXECUTION.md](ISSUE_90_DISCOVERY_TO_EXECUTION.md).
- **Plan validation (technical):** [PLAN_VALIDATION.md](PLAN_VALIDATION.md).
- **E2E verification steps:** [../scripts/verify-discovery-e2e.md](../scripts/verify-discovery-e2e.md).
