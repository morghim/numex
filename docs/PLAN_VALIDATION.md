# Plan Validation (Planning Workflow)

Plan validation is an optional **second model** step in the planning workflow. After a plan is produced, a separate model validates it against the **goal** and **issue context** and returns **structured gaps** (missing or inconsistent items). Validation is **best-effort and non-blocking**: the workflow never fails if validation errors or returns invalid output.

---

## Environment variables

| Variable | Default | Description |
|----------|---------|-------------|
| **`PLAN_VALIDATION_ENABLED`** | `true` | Set to `false` to disable the plan-validation step. When disabled, the activity returns `{ gaps: [] }` immediately without calling the model. Use this to avoid extra cost/latency or to roll back behavior without a code change. |
| **`MODEL_PLAN_VALIDATION`** | (see below) | Model used for the validation call. Falls back to `MODEL_REVIEW`, then `MODEL`. Prefer a cheaper/faster model here to limit cost and latency (e.g. `anthropic/claude-3-haiku-20240307`). |

### Model selection (MODEL_PLAN_VALIDATION)

The plan-validation step uses **model stage `planValidation`**. Resolution order:

1. **`MODEL_PLAN_VALIDATION`** — if set, this model is used for validation only.
2. **`MODEL_REVIEW`** — if `MODEL_PLAN_VALIDATION` is unset, the review model is used.
3. **`MODEL`** — if both are unset, the default app model is used.

Validation is **non-blocking**: on timeout, parse failure, or model error the workflow continues with empty `validationGaps`. See **Non-blocking behavior** below.

---

## Validation step

1. **When:** After the planner produces and normalizes the plan (Step 6a in the planning workflow), before todo extraction.
2. **Inputs:** Normalized plan text, goal context (title, description, prompt), and optional issue details (`issueDetails` when present).
3. **Activity:** `validatePlanActivity` builds a validation prompt and calls the agent with **model stage `planValidation`** (separate from the planning model). Timeouts: 2 min activity, 3 min workflow proxy.
4. **Output:** Parsed **gaps** (see shape below). On parse failure or any error, the activity returns `{ gaps: [] }`; the workflow catches errors and continues with empty gaps.

---

## Output shape: `validationGaps`

The planning workflow output includes:

- **`validationGaps`** — Array of gap objects, or empty/omitted when validation is disabled or fails.

Each gap has:

| Field | Required | Type | Description |
|-------|----------|------|-------------|
| **`description`** | Yes | string | Short description of the gap (missing or inconsistent vs goal/issues). |
| **`severity`** | No | `'low' \| 'medium' \| 'high' \| 'critical'` | Severity of the gap. |
| **`category`** | No | string | Optional category label. |
| **`suggestedFix`** | No | string | Optional suggested fix. |

Example:

```json
{
  "validationGaps": [
    {
      "description": "Plan does not mention testing the new API endpoint.",
      "severity": "medium",
      "category": "testing"
    }
  ]
}
```

When validation is disabled or fails, `validationGaps` is `[]` or omitted. Downstream code should treat missing `validationGaps` as “no gaps.”

---

## Non-blocking behavior

- Validation **never fails the workflow**. The workflow wraps the validation call in try/catch; on timeout, parse failure, or model error, it continues with empty gaps.
- The activity parses the model response defensively; invalid or non-compliant JSON yields `{ gaps: [] }` instead of throwing.
- To disable validation without code changes, set **`PLAN_VALIDATION_ENABLED=false`**.

---

## Validation result storage and timeout/skip (Issue #90)

To avoid validation blocking indefinitely: (1) When the planning workflow completes, it saves a plan validation record with result `pending` and `plan_completed_at`. (2) If no human approval/rejection is recorded before `PLAN_VALIDATION_TIMEOUT_MS` elapses, the next read applies the configured skip behavior and stores that result + timestamp. (3) Workflow input `skipHumanValidation: true` can store result `approved` immediately.

**Env:** `PLAN_VALIDATION_TIMEOUT_MS` (default 24h), `PLAN_VALIDATION_SKIP_IF_TIMEOUT` (`approve` | `reject` | `skip-create`). Storage: table `plan_validations`; activities `savePlanValidationPendingActivity`, `getOrSetPlanValidationResultActivity`.

---

## Related files

- **Workflow:** `src/temporal/workflows/planning.workflow.ts` — Step 6a (validation), Step 6b (cover-gaps loop), `validationGaps` on output, optional “Plan validation gaps” section in GitHub comment.
- **Activity:** `src/temporal/activities/plan-validation.activities.ts`
- **Contract:** `src/contracts/plan-validation.contract.ts`
- **Config:** `src/config/index.ts` — `planValidationEnabled`, `modelRouting.planValidation`

See **[ISSUE_82_EXECUTION_PLAN.md](ISSUE_82_EXECUTION_PLAN.md)** for the full implementation plan, risks, rollback, and test plan.
