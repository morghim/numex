# E2E Verification: Discovery-to-Execution Flow (Issue #90)

This document describes how to verify the full discovery-to-execution flow end-to-end (Discussion → Trigger → Plan → Validate → Create issues → Execute). Use it for manual E2E checks or CI verification narratives.

## Prerequisites

- Temporal server and worker running (e.g. `npm run worker` or your deployment).
- GitHub repo and issue available; webhook endpoint receiving `issue_comment` events (or use CLI only).
- Config: `ENABLE_DISCUSSION_QA`, `ENABLE_CREATE_ISSUES_FROM_PLAN` not `false`; project has workspace and (for GitHub issues) `githubProjectNumber` or `CREATE_GITHUB_ISSUES_FROM_PLAN=true`.

## 1. Webhook path: /proceed-to-plan

1. Open a GitHub issue in the target repo.
2. (Optional) Post a non-command comment; with `ENABLE_DISCUSSION_QA` enabled you should get an agent Q&A reply.
3. Comment: `@numrh-saas /proceed-to-plan`
4. Expect: HTTP 202 from webhook; server logs show planning workflow started; a "Planning started" comment on the issue with workflow ID.
5. Wait for the planning workflow to complete. A plan comment should appear.
6. If plan validation is enabled: approve via `@numrh-saas /approve-plan` (or wait for timeout/skip). Then either create-issues runs automatically (when approved) or run: `npm run cli workflow create-issues-from-plan --repo <owner/repo> --issue <number> --workspace <path>`.
7. Confirm sub-issues exist (when create-issues was run and validation approved).

## 2. CLI path: workflow discovery

1. From repo root: `npx tsx src/cli/index.ts workflow discovery --repo <owner/repo> --issue <issue_number> [--workspace <path>]`
2. Expect: "Discovery (planning workflow)" section and planning workflow started (same as webhook).
3. After plan completes, use `/approve-plan` on the issue or wait for timeout, then run `workflow create-issues-from-plan` as above if needed.
4. Confirm sub-issues when create-issues ran.

## 3. Automated tests (unit + integration)

Run the test suites that cover the discovery flow:

```bash
# Issue comment handler (discussion Q&A)
npm test -- --run src/webhook/handlers/__tests__/issue-comment.handler.test.ts

# Mention command and /proceed-to-plan dispatch
npm test -- --run src/webhook/handlers/__tests__/mention-command.handler.test.ts

# Webhook route: /proceed-to-plan routed to mention handler
npm test -- --run src/api/__tests__/integration/webhook.integration.test.ts

# Planning workflow (createIssuesAfterPlan, validation chain)
npm test -- --run src/temporal/workflows/__tests__/planning.workflow.test.ts

# Plan validation and create-issues-from-plan activities
npm test -- --run src/temporal/activities/__tests__/plan-validation.activities.test.ts
npm test -- --run src/temporal/activities/__tests__/create-issues-from-plan.activities.test.ts
```

All of the above should pass for the discovery flow to be considered verified at the unit/integration level.

## Reference

- Full design and flow: [docs/ISSUE_90_DISCOVERY_TO_EXECUTION.md](../docs/ISSUE_90_DISCOVERY_TO_EXECUTION.md)
- Webhook commands: [docs/WEBHOOK_COMMANDS.md](../docs/WEBHOOK_COMMANDS.md)
- Plan validation: [docs/PLAN_VALIDATION.md](../docs/PLAN_VALIDATION.md)
