# Practical Execution Plan: Issue #82 — Plan-validation activity

**Issue:** [morghim/numex#82](https://github.com/morghim/numex/issues/82)  
**Type:** feature  
**Status:** Implementation complete; remaining: documentation and verification.

---

## Plan

1. **Gaps contract** ✅  
   `src/contracts/plan-validation.contract.ts`: Zod schema (description required; severity, category, suggestedFix optional), `parsePlanValidationOutput(raw)`, exported types. Exported from `contracts/index.ts`.

2. **planValidation model stage** ✅  
   `src/config/index.ts`: `planValidationEnabled`, `modelRouting.planValidation` (env `MODEL_PLAN_VALIDATION` → `MODEL_REVIEW` → `MODEL`). `src/services/model-routing.service.ts`: `ModelStage` includes `planValidation`, default route and `routeAllStages`. `src/contracts/decision.contract.ts`: stage enum includes `planValidation`.

3. **validatePlanActivity** ✅  
   `src/temporal/activities/plan-validation.activities.ts`: Input (planText, goalContext, issueDetails?, workspacePath). Builds validation prompt; calls `cursorAgentService.spawnAgentAndCollectResponse` with `modelStage: 'planValidation'` (2 min timeout). Parses with plan-validation contract; returns `{ gaps }`; on parse/error returns `{ gaps: [] }`. Registered in `main.worker.ts`.

4. **Planning workflow integration** ✅  
   `src/temporal/workflows/planning.workflow.ts`: Step 6a after plan production — `validatePlanActivity(normalizedPlan, goalContext, issueDetails)` in try/catch; `PlanningWorkflowOutput.validationGaps`; GitHub comment includes “### ⚠️ Plan validation gaps” when `validationGaps.length > 0`. Validation is best-effort (never fails workflow).

5. **Tests** ✅  
   Contract: `src/contracts/__tests__/plan-validation.contract.test.ts`. Activity: `src/temporal/activities/__tests__/plan-validation.activities.test.ts` (mocked agent, modelStage, empty on parse failure). Workflow: `planning.workflow.test.ts` — validationGaps in output, workflow succeeds when validation throws.

6. **Remaining**  
   - **Documentation:** Document `MODEL_PLAN_VALIDATION`, `PLAN_VALIDATION_ENABLED`, validation step, output shape, non-blocking behavior.  
   - **Verification:** Run planning workflow E2E (or sandbox) and confirm validation runs and gaps appear in result/comment.

---

## Files to inspect

| Area | Files |
|------|--------|
| **Planning workflow** | `src/temporal/workflows/planning.workflow.ts` — Step 6a, `validationGaps`, comment section |
| **Plan-validation activity** | `src/temporal/activities/plan-validation.activities.ts` — prompt, model call, parse |
| **Agent / model** | `src/temporal/activities/agent.activities.ts` — modelStage usage; `src/services/cursor-agent.service.ts` — spawnAgentAndCollectResponse |
| **Model routing & config** | `src/config/index.ts`, `src/services/model-routing.service.ts` — planValidation stage |
| **Contracts** | `src/contracts/plan-validation.contract.ts`, `src/contracts/index.ts` |
| **Worker** | `src/temporal/workers/main.worker.ts` — validatePlanActivity registration |
| **Plan command / context** | `src/webhook/handlers/commands/plan.command.ts` — goal + issueDetails to workflow |
| **Decision contract** | `src/contracts/decision.contract.ts` — stage enum |
| **Tests** | `src/contracts/__tests__/plan-validation.contract.test.ts`, `src/temporal/activities/__tests__/plan-validation.activities.test.ts`, `src/temporal/workflows/__tests__/planning.workflow.test.ts` |

---

## Risks

- **Cost/latency:** Second model call per plan. Mitigated by dedicated model (`MODEL_PLAN_VALIDATION`), 2 min activity timeout, 3 min workflow proxy timeout, and `PLAN_VALIDATION_ENABLED=false` to disable.
- **Schema drift:** Validator may return non-compliant JSON. Mitigated by defensive parsing: `parsePlanValidationOutput` returns `null` on failure; activity returns `{ gaps: [] }`; workflow never fails on validation.
- **Validation must not block planning:** Workflow wraps validation in try/catch and continues with empty gaps on any error.
- **Contract changes:** If gaps schema is extended, document and consider backward compatibility for existing consumers of `validationGaps`.

---

## Test plan

1. **Contract**  
   - Valid JSON with required/optional gap fields → parsed shape matches.  
   - Invalid JSON or missing required fields → `parsePlanValidationOutput` returns `null` (no throw).  
   - Empty `gaps` array → valid result with `gaps: []`.  
   - Run: `npm test -- plan-validation.contract.test`

2. **Activity**  
   - Mock returns valid gap JSON → activity result has correct `gaps`.  
   - Mock returns invalid/non-JSON → activity returns `{ gaps: [] }`.  
   - Assert agent called with model from `route('planValidation')`.  
   - Run: `npm test -- plan-validation.activities.test`

3. **Workflow**  
   - After plan production, `validatePlanActivity` invoked with normalized plan and goal/issue context.  
   - Output includes `validationGaps` when activity returns gaps.  
   - When `validatePlanActivity` throws, workflow still succeeds; `validationGaps` empty or omitted.  
   - Run: `npm test -- planning.workflow.test`

4. **Integration (optional)**  
   - Run planning workflow E2E (or sandbox) with real/sandbox model; confirm validation step runs and gaps appear in result and in GitHub comment when present.

---

## Rollback

- **Fast disable (no code change):** Set `PLAN_VALIDATION_ENABLED=false` and redeploy; validation step is skipped, activity returns `{ gaps: [] }`.
- **Code revert (if needed):**  
  1. **Workflow** — Remove Step 6a and `validationGaps` from `planning.workflow.ts`; restore previous `PlanningWorkflowOutput` and comment shape.  
  2. **Worker** — Remove `validatePlanActivity` from `main.worker.ts` and workflow proxy/import in `planning.workflow.ts`.  
  3. **Activity + contract** — Remove `plan-validation.activities.ts`; remove plan-validation contract and its export from `contracts/index.ts`.  
  4. **Config/routing** — Revert `planValidationEnabled` and `modelRouting.planValidation` in config; revert `planValidation` from `ModelStage`, `defaultRoutes`, and `routeAllStages` in model-routing service; revert `decision.contract.ts` stage enum if desired.

---

## Todos

- [x] **CRITICAL**: Define plan-validation gaps contract — schema, parser, export from contracts/index.ts, unit tests. *(Done)*
- [x] **CRITICAL**: Add planValidation model stage — config and model-routing service. *(Done)*
- [x] **CRITICAL**: Implement validatePlanActivity — inputs, second model via planValidation stage, return gaps; empty on parse/error; register in worker. *(Done)*
- [x] **CRITICAL**: Invoke validatePlanActivity in planning workflow after plan production — add validationGaps to output, catch errors so workflow never fails. *(Done)*
- [x] **HIGH**: Unit tests for contract parser and validatePlanActivity. *(Done)*
- [x] **HIGH**: Planning workflow test — validatePlanActivity invoked, output shape, workflow succeeds when validation throws. *(Done)*
- [x] **MEDIUM**: Include validation gaps in GitHub plan comment when gaps exist. *(Done)*
- [x] **LOW**: Documentation — document `MODEL_PLAN_VALIDATION`, `PLAN_VALIDATION_ENABLED`, validation step, output shape (`validationGaps`), and non-blocking behavior. *(See [docs/PLAN_VALIDATION.md](PLAN_VALIDATION.md) and .env.example.)*
- [ ] **LOW**: Optional E2E verification — run planning workflow with real/sandbox model and confirm validation runs and gaps appear in result/comment.
