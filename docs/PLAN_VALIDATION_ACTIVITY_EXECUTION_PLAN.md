# Execution Plan: Add plan-validation activity to planning workflow (Issue #82)

**Type:** feature  
**Issue:** [morghim/numex#82](https://github.com/morghim/numex/issues/82)

---

## Plan

1. **Define gaps contract**  
   Add `src/contracts/plan-validation.contract.ts` with a Zod schema for structured gaps: required `description`, optional `severity`, `category`, `suggestedFix`. Provide `parsePlanValidationOutput(raw)` (extract JSON block, parse, validate) and export types. Follow the same pattern as `planning.contract.ts` and `review.contract.ts`. Export from `contracts/index.ts`.

2. **Add planValidation model stage**  
   In `src/config/index.ts`: add `modelRouting.planValidation` (e.g. `process.env.MODEL_PLAN_VALIDATION || process.env.MODEL_REVIEW || process.env.MODEL || 'auto'`). In `src/services/model-routing.service.ts`: extend `ModelStage` with `'planValidation'`, add default route in `defaultRoutes`, and include it in `routeAllStages`. If `decision.contract.ts` lists stages, add `planValidation` to the enum for consistency.

3. **Implement validatePlanActivity**  
   New file `src/temporal/activities/plan-validation.activities.ts`. Activity signature: `validatePlanActivity(planText, goalContext, issueDetails?)` where `goalContext` is `{ title: string; description?: string; prompt?: string }` and `issueDetails` matches `PlanningWorkflowInput.issueDetails`. Build a validation prompt that includes the plan, goal (title/description/prompt), and issue context; call `getAgentResponseActivity` with a **different model** via `modelStage: 'planValidation'` (no `taskId` or session). Parse the response with the plan-validation contract; return `{ gaps: PlanValidationGap[] }`. On parse failure or activity error, return `{ gaps: [] }` (or optionally `{ gaps: [], parseError?: string }`) so the workflow never fails due to validation. Register the activity in `src/temporal/workers/main.worker.ts`.

4. **Wire planning workflow**  
   In `src/temporal/workflows/planning.workflow.ts`:  
   - Proxy the new activity (e.g. `validatePlanActivity`) from plan-validation activities with a reasonable timeout (e.g. 5–10 minutes) and retries.  
   - After the planner produces the plan and it is parsed/normalized (after the existing “Step 6” / `getAgentResponseActivity` and `parsePlanningOutput` / `planningContractToMarkdown`), invoke `validatePlanActivity(normalizedPlan, { title: task.title, description: task.description, prompt: input.prompt }, input.issueDetails)`.  
   - Wrap the call in try/catch; on failure log and set `validationGaps = []`.  
   - Extend `PlanningWorkflowOutput` with optional `validationGaps?: Array<{ description: string; severity?: string; category?: string; suggestedFix?: string }>`.  
   - Pass `validationGaps` into the result object. Optionally add a short “Plan validation gaps” section in the GitHub comment when `validationGaps.length > 0` (see Todos).

5. **Tests**  
   - **Contract:** Unit tests for `parsePlanValidationOutput`: valid JSON with one/multiple gaps, invalid JSON, empty `gaps`, missing optional fields.  
   - **Activity:** Unit tests for `validatePlanActivity`: mock `getAgentResponseActivity` to return valid gap JSON; return empty gaps on parse failure; verify `modelStage: 'planValidation'` is passed.  
   - **Workflow:** Extend `src/temporal/workflows/__tests__/planning.workflow.test.ts` (or equivalent) to assert that the workflow invokes `validatePlanActivity` after the plan is produced, that the output shape includes `validationGaps`, and that when the validation activity throws, the workflow still completes successfully with `validationGaps` empty or omitted.

6. **Documentation and optional reporting**  
   Document `MODEL_PLAN_VALIDATION` (and fallback to `MODEL_REVIEW`/`MODEL`) and that plan-validation runs after planning with a separate model; note that validation failure is non-blocking. Optionally implement the GitHub comment section for validation gaps (see Todos).

---

## Files to inspect

| Area | Files |
|------|--------|
| **Planning workflow** | `src/temporal/workflows/planning.workflow.ts` – where to call validation after plan production; `PlanningWorkflowInput` / `PlanningWorkflowOutput` |
| **Agent / model usage** | `src/temporal/activities/agent.activities.ts` – `getAgentResponseActivity` and `modelStage` usage |
| **Model routing & config** | `src/services/model-routing.service.ts`, `src/config/index.ts` – add `planValidation` stage and env |
| **Contracts** | `src/contracts/planning.contract.ts`, `src/contracts/review.contract.ts`, `src/contracts/index.ts` – patterns for schema + parser; add plan-validation contract |
| **Worker registration** | `src/temporal/workers/main.worker.ts` – register new activity |
| **Plan command (context)** | `src/webhook/handlers/commands/plan.command.ts` – how `issueDetails` and goal context are passed into the workflow |
| **Decision contract** | `src/contracts/decision.contract.ts` – stage enum if used elsewhere |

---

## Risks

- **Cost and latency:** A second LLM call per plan increases cost and adds latency. Mitigate with a dedicated, possibly cheaper/faster model for `planValidation` (e.g. via `MODEL_PLAN_VALIDATION`) and a bounded activity timeout.
- **Schema drift:** The validator model might return JSON that doesn’t match the contract. Mitigate by defensive parsing: on parse/validation failure return `gaps: []` and optionally log; do not fail the workflow.
- **Validation failure must not block planning:** The workflow should treat validation as best-effort: catch activity errors and continue with empty or no `validationGaps`.
- **Contract stability:** If the gaps schema changes, existing workflows or clients might expect the old shape. Version or extend the contract carefully and document changes.

---

## Test plan

1. **Contract**  
   - Valid JSON with required and optional gap fields → parsed shape matches.  
   - Invalid JSON / missing required `gaps` or item `description` → `parsePlanValidationOutput` returns `null` or safe default (no throw).  
   - Empty `gaps` array → valid result with `gaps: []`.

2. **Activity**  
   - With mock returning valid gap JSON → activity result has correct `gaps` and structure.  
   - With mock returning non-JSON or invalid schema → activity returns `{ gaps: [] }` (and optionally `parseError`).  
   - Assert the activity calls the agent with `modelStage: 'planValidation'`.

3. **Workflow**  
   - With mocked activities: after planner produces plan, `validatePlanActivity` is invoked with the normalized plan and goal/issue context.  
   - Output includes `validationGaps` when the validation activity returns gaps.  
   - When `validatePlanActivity` throws, workflow still returns success and does not include or sets empty `validationGaps`.

4. **Integration (optional)**  
   - Run planning workflow end-to-end with a real or sandbox model and confirm validation step runs and gaps appear in the result (and optionally in the GitHub comment).

---

## Configuration (implemented)

- **`PLAN_VALIDATION_ENABLED`** (default: `true`) – Set to `false` to disable the plan-validation step without code change. When disabled, the activity returns `{ gaps: [] }` immediately.
- **`MODEL_PLAN_VALIDATION`** – Model used for the validation call. Falls back to `MODEL_REVIEW`, then `MODEL`. Use a cheaper/faster model here to limit cost and latency. The activity also uses a 2-minute timeout and the workflow activity proxy uses a 3-minute start-to-close timeout to bound latency.
- **Output** – `PlanningWorkflowOutput.validationGaps` is an optional array of `{ description, severity?, category?, suggestedFix? }`. Omitted when empty. Validation is best-effort: on activity or parse failure the workflow continues with empty gaps.

---

## Rollback

- **Feature-level:** Set `PLAN_VALIDATION_ENABLED=false` and deploy; no code revert required for a quick disable.
- **Code-level (otherwise revert in this order to avoid broken references):**
  1. **Workflow** – Remove the validation step (Step 6a) and `validationGaps` from `planning.workflow.ts`; restore previous `PlanningWorkflowOutput` and GitHub comment shape.
  2. **Worker / activity registration** – Remove `validatePlanActivity` from `main.worker.ts` and the workflow proxy in `planning.workflow.ts` (import + proxy + any references).
  3. **Activity + contract** – Remove `plan-validation.activities.ts`; remove plan-validation contract and its export from `contracts/index.ts`.
  4. **Config / routing** – Revert `planValidationEnabled` and `modelRouting.planValidation` in `config/index.ts`; revert `planValidation` from `ModelStage`, `defaultRoutes`, and `routeAllStages` in `model-routing.service.ts`; revert `decision.contract.ts` stage enum if desired.

---

## Todos

- [x] **CRITICAL**: Define plan-validation gaps contract (`contracts/plan-validation.contract.ts`) – schema (description required; severity, category, suggestedFix optional), parser, export from `contracts/index.ts`, and unit tests for parser.
- [x] **CRITICAL**: Add planValidation model stage – config `modelRouting.planValidation` and `ModelStage` in model-routing service; keep existing planning/review stages unchanged.
- [x] **CRITICAL**: Implement validatePlanActivity – new activity (plan + goal + issueDetails), call agent with `modelStage: 'planValidation'`, return structured gaps; on parse/error return empty gaps; register in main.worker.
- [x] **CRITICAL**: Invoke validatePlanActivity in planning workflow after plan production – call after normalize, add `validationGaps` to output, catch errors so workflow never fails on validation.
- [x] **HIGH**: Unit tests for contract parser and validatePlanActivity – valid/invalid/empty cases; mock agent; assert modelStage.
- [x] **HIGH**: Planning workflow test – validatePlanActivity invoked after plan, output shape includes validationGaps; workflow succeeds when validation throws.
- [x] **MEDIUM**: Optional: include validation gaps in GitHub plan comment when gaps exist *(implemented in planning.workflow.ts — "### ⚠️ Plan validation gaps" section)* (e.g. “### Plan validation gaps” section).
- [x] **LOW**: Documentation – document `MODEL_PLAN_VALIDATION`, validation step, output shape, and non-blocking behavior. *(See PLAN_VALIDATION.md and Configuration section above.)*

---

*Execution plan created for Issue #82. Track actionable todos in the MCP todo list “Issue #82: Add plan-validation activity to planning workflow” (projectTag: numex-plan-validation).*
