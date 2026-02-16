# Validate-Implementation resultJson Contract

This document defines the **resultJson** shape stored by `/validate-implementation` and read by `/fix-validate` so both stay in sync.

## Source of truth

- **Code:** `src/contracts/validate-implementation.contract.ts`
- **Types:** `ValidateImplementationResult`, `ValidateImplementationGap`
- **Parser:** `parseValidateImplementationResult(raw)` — use when reading from CommandRun.resultJson

## resultJson shape

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `kind` | `'validate-implementation'` | yes | Discriminator so fix-validate can confirm it's a validate result |
| `coverageReport` | string | yes | Short summary: e.g. "covers all needs" or list of missing items |
| `gaps` | array | yes (default `[]`) | List of gaps; each item can have `description`, `severity`, `file`, `suggestedFix` |
| `runAt` | string (ISO) | no | When the validation ran; shown in fix-validate comment (stale-validate note) |

### Gap item shape

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `description` | string | yes | What is missing or wrong |
| `severity` | `'low' \| 'medium' \| 'high' \| 'critical'` | no | Optional severity |
| `file` | string | no | Relevant file path if known |
| `suggestedFix` | string | no | Optional suggestion for fixing the gap |

## Who writes / who reads

- **Writer:** The validate-implementation workflow builds an object matching this shape and passes it to `markCommandRunDoneActivity(..., { json: storedResult })`. The workflow sets `kind`, `coverageReport`, `gaps`, and `runAt`.
- **Reader:** The fix-validate command handler loads the most recent run with `getRecentByTargetAndCommand(..., command: '/validate-implementation')`, then parses `run.resultJson` with `parseValidateImplementationResult()`. If the result is valid, it uses `coverageReport` and `gaps` to build the fix prompt and `runAt` for the comment.

## Changing the contract

If you add or change fields in `validate-implementation.contract.ts`, update:

1. The schema and types in the contract file
2. The validate-implementation workflow where it builds `storedResult`
3. The fix-validate handler if it should use the new field
4. This doc (VALIDATE_IMPLEMENTATION_RESULT_JSON.md)
