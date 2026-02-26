#!/usr/bin/env bash
# Run DeepSeek (llama.cpp/llama-server) via Docker Compose and smoke-test it.
#
# Prerequisites: Docker Compose, enough RAM for DeepSeek-R1-Distill-Qwen-1.5B (or GPU with DEEPSEEK_GPU_LAYERS=99)
#
# Usage:
#   ./scripts/run-deepseek-and-test.sh          # start deepseek, wait, then test
#   ./scripts/run-deepseek-and-test.sh --test-only   # only run test (assume deepseek already up)

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
TEST_SCRIPT="$REPO_ROOT/scripts/testing/test-llm-server.sh"
DEEPSEEK_URL="${DEEPSEEK_URL:-http://localhost:8000}"
MODEL_NAME="${MODEL_NAME:-deepseek-ai/DeepSeek-R1-Distill-Qwen-1.5B}"
TEST_ONLY=false

for arg in "$@"; do
  case "$arg" in
    --test-only) TEST_ONLY=true ;;
  esac
done

cd "$REPO_ROOT"

if [ "$TEST_ONLY" = false ]; then
  echo "=== Starting DeepSeek (profile: deepseek) ==="
  docker compose --profile deepseek up -d deepseek
  echo "Waiting for DeepSeek to be ready (polling $DEEPSEEK_URL/v1/models every 15s, up to 5 min)..."
  for i in $(seq 1 20); do
    if curl -fsS --max-time 5 "$DEEPSEEK_URL/v1/models" >/dev/null 2>&1; then
      echo "DeepSeek is ready."
      break
    fi
    if [ "$i" -eq 20 ]; then
      echo "Timeout waiting for DeepSeek. Check: docker compose --profile deepseek logs -f deepseek"
      exit 1
    fi
    sleep 15
  done
fi

echo ""
echo "=== Running LLM smoke test ==="
MODEL_NAME="$MODEL_NAME" "$TEST_SCRIPT" "$DEEPSEEK_URL"
