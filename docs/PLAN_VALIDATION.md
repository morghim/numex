# Plan Validation (Planning Workflow)

Plan validation is an optional **second model** step in the planning workflow. After a plan is produced, a separate model validates it against the **goal** and **issue context** and returns **structured gaps** (missing or inconsistent items). Validation is **best-effort and non-blocking**: the workflow never fails if validation errors or returns invalid output.

---

## Environment variables

| Variable | Default | Description |
|----------|---------|-------------|
| **`PLAN_VALIDATION_ENABLED`** | `true` | Set to `false` to disable the plan-validation step. When disabled, the activity returns `{ gaps: [] }` immediately without calling the model. Use this to avoid extra cost/latency or to roll back behavior without a code change. |
| **`MODEL_PLAN_VALIDATION`** | (see below) | Model used for the validation call. Falls back to `MODEL_REVIEW`, then `MODEL`. Prefer a cheaper/faster model here to limit cost and latency (e.g. `anthropic/claude-3-haiku-20240307`). |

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

## Cover-gaps loop (Step 6b, Issue #98)

When validation returns **gaps**, the workflow may run a **cover-gaps loop** up to **2 times**:

1. **Revise:** Build a prompt with the current plan and the list of gaps (description + suggested fix). Call the planner again (same session, `getAgentResponseActivity` with `modelStage: 'planning'`). Parse the response with the planning contract.
2. **Re-validate:** Call `validatePlanActivity` with the revised plan. Update the current plan and gap list from the result.
3. If the new gap list is empty, exit the loop. Otherwise repeat until 2 iterations or on any failure.

**Failure handling:** If the revise call (agent or parse) or re-validation throws, the loop breaks and the workflow keeps the **last good plan** and the **last known validation gaps**. The workflow never fails.

**Output:** The **final plan** (after the loop or the initial plan if no gaps) and **final validation gaps** are used for todo extraction, GitHub comment, and workflow output.

---

## Related files

- **Workflow:** `src/temporal/workflows/planning.workflow.ts` — Step 6a (validation), Step 6b (cover-gaps loop), `validationGaps` on output, optional “Plan validation gaps” section in GitHub comment.
- **Activity:** `src/temporal/activities/plan-validation.activities.ts`
- **Contract:** `src/contracts/plan-validation.contract.ts`
- **Config:** `src/config/index.ts` — `planValidationEnabled`, `modelRouting.planValidation`

See **[ISSUE_82_EXECUTION_PLAN.md](ISSUE_82_EXECUTION_PLAN.md)** for the full implementation plan, risks, rollback, and test plan.
