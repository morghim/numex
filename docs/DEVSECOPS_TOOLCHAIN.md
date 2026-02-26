# DevSecOps toolchain

The platform runs security and quality tools as **Temporal activities** inside the worker (or sandbox). This document lists required tools, where they are used, and how to install them in the worker image.

## Tool matrix

| Category | Tool | Purpose | Activity | Worker / sandbox |
|----------|------|---------|----------|------------------|
| **SAST** | ESLint | JS/TS code quality + security rules | `runPreReviewToolsActivity` (pre-review), build lint | Node/npx (already present) |
| **SAST** | Semgrep | Multi-language SAST | `runSemgrepActivity`, `runPreReviewToolsActivity` | Install Semgrep in worker image |
| **SCA** | npm / pnpm / yarn audit | Node dependency vulnerabilities | `runDependencyAuditActivity` | Package managers (already present) |
| **SCA** | Trivy | FS and container image CVE scan | `runTrivyScanActivity` | Install Trivy in worker image |
| **Secrets** | Gitleaks | Secret detection in repo | `runSecretsScanActivity` | Install Gitleaks in worker image |

## Installing tools in the worker image

For full DevSecOps workflows (security-scan, dependency-audit, container-scan), the worker base image (e.g. `Dockerfile.worker` or the image used for sandbox) should include:

- **Semgrep**: `pip install semgrep` or [install script](https://semgrep.dev/docs/getting-started/installation/).
- **Trivy**: See [Trivy installation](https://aquasecurity.github.io/trivy/latest/docs/installation/).
- **Gitleaks**: See [Gitleaks installation](https://github.com/gitleaks/gitleaks?tab=readme-ov-file#installation).

If a tool is missing, the corresponding activity returns empty results and logs a warning (non-fatal).

## Configuration (project.config automations)

Security-related keys under `automations`:

- `securityScanOnPR` (boolean): Run security scan workflow on PR open/sync.
- `dependencyAuditOnPR` (boolean): Run dependency audit on PR.
- `secretsScanOnPush` (boolean): Run secrets scan on push; starts `secretsScanOnPushWorkflow` (scans workspace).
- `containerScanOnBuild` (boolean): Run container scan when a build-like `workflow_run` completes successfully; image ref is derived from repo + head SHA (e.g. `ghcr.io/owner/repo:abc1234`).
- `autoRemediateSecurity` ('issue' | 'pr_comment' | 'block'): How to remediate findings.

See `docs/WEBHOOK_AUTOMATION.md` for the full list of automation keys.
