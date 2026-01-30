#!/usr/bin/env bash
# Run full test suite and a quick manual check with the real repo.
# Usage: from repo root: ./scripts/run-full-suite-and-manual-check.sh

set -e
cd "$(dirname "$0")/.."

echo "============================================================"
echo "Full suite: Vitest"
echo "============================================================"
npm run test -- --run
echo ""

echo "============================================================"
echo "Quick manual check with real repo (createWorktreeOnRemoteBranch)"
echo "============================================================"
npx tsx scripts/manual-check-real-repo.ts
echo ""

echo "============================================================"
echo "✅ Full suite and manual check completed"
echo "============================================================"
