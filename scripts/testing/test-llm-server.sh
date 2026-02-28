#!/usr/bin/env bash
# test-llm-server.sh — smoke-test the Dockerfile.llm container or any OpenAI-compatible LLM server
#
# Usage:
#   ./scripts/testing/test-llm-server.sh [BASE_URL] [MODEL_NAME]
#   ./scripts/testing/test-llm-server.sh [--no-health] [BASE_URL] [MODEL_NAME]
#
# Env:
#   LOCAL_MODEL_BASE_URL — default BASE_URL if not passed
#   MODEL_NAME          — model id for chat/completions (default: Qwen3-Coder-Next)
#   SKIP_HEALTH=1      — skip /health check (use for vLLM or servers without /health)
#
# Examples:
#   ./scripts/testing/test-llm-server.sh
#   ./scripts/testing/test-llm-server.sh http://localhost:8000
#   SKIP_HEALTH=1 MODEL_NAME=deepseek-ai/DeepSeek-R1-Distill-Qwen-1.5B ./scripts/testing/test-llm-server.sh http://localhost:8000

set -euo pipefail

SKIP_HEALTH="${SKIP_HEALTH:-0}"
ARG1="${1:-}"
ARG2="${2:-}"
if [ "$ARG1" = "--no-health" ]; then
  SKIP_HEALTH=1
  shift
  ARG1="${1:-}"
  ARG2="${2:-}"
fi

BASE_URL="${ARG1:-${LOCAL_MODEL_BASE_URL:-http://localhost:8080}}"
BASE_URL="${BASE_URL%/v1}"   # strip trailing /v1 if present
MODEL_NAME="${ARG2:-${MODEL_NAME:-Qwen3-Coder-Next}}"

PASS=0
FAIL=0

ok()   { echo "  PASS: $*"; ((PASS++)) || true; }
fail() { echo "  FAIL: $*"; ((FAIL++)) || true; }

echo ""
echo "=== LLM Server Smoke Test ==="
echo "    Target: $BASE_URL"
echo ""

# ── 1. Health endpoint (optional if SKIP_HEALTH=1) ─────────────────────────────
if [ "$SKIP_HEALTH" = "1" ]; then
  echo "1. Health check (skipped, SKIP_HEALTH=1)"
  ok "Health check skipped"
else
  echo "1. Health check ($BASE_URL/health)"
  HEALTH=$(curl -fsS --max-time 10 "$BASE_URL/health" 2>&1) || { fail "Health endpoint unreachable: $HEALTH"; FAIL=$((FAIL+1)); }
  if echo "$HEALTH" | grep -q '"status"'; then
    ok "Health endpoint returned JSON with 'status' field"
  else
    fail "Health response missing 'status': $HEALTH"
  fi
fi

# ── 2. Models list ────────────────────────────────────────────────────────────
echo "2. Models list ($BASE_URL/v1/models)"
MODELS=$(curl -fsS --max-time 10 "$BASE_URL/v1/models" 2>&1) || { fail "Models endpoint unreachable"; }
if echo "$MODELS" | grep -q '"data"'; then
  ok "Models endpoint returned data array"
else
  fail "Models endpoint unexpected response: ${MODELS:0:200}"
fi

# ── 3. Chat completions (non-streaming) ───────────────────────────────────────
echo "3. Chat completions ($BASE_URL/v1/chat/completions)"
CHAT=$(curl -fsS --max-time 60 \
  -H "Content-Type: application/json" \
  -d "{
    \"model\": \"$MODEL_NAME\",
    \"messages\": [{\"role\": \"user\", \"content\": \"Reply with the single word: READY\"}],
    \"max_tokens\": 10,
    \"temperature\": 0
  }" \
  "$BASE_URL/v1/chat/completions" 2>&1) || { fail "Chat completions endpoint unreachable or timed out (model may still be loading)"; }

if echo "$CHAT" | grep -q '"choices"'; then
  ok "Chat completions returned choices array"
  CONTENT=$(echo "$CHAT" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d['choices'][0]['message']['content'])" 2>/dev/null || echo "")
  if [ -n "$CONTENT" ]; then
    ok "Response content: '$CONTENT'"
  else
    fail "Could not extract content from response"
  fi
else
  fail "Chat completions unexpected response: ${CHAT:0:400}"
fi

# ── 4. Streaming completions ──────────────────────────────────────────────────
echo "4. Streaming chat completions (stream=true)"
STREAM_LINE=$(curl -fsS --max-time 60 \
  -H "Content-Type: application/json" \
  -d "{
    \"model\": \"$MODEL_NAME\",
    \"messages\": [{\"role\": \"user\", \"content\": \"Say: OK\"}],
    \"max_tokens\": 5,
    \"stream\": true
  }" \
  "$BASE_URL/v1/chat/completions" 2>&1 | head -5) || { fail "Streaming endpoint unreachable or timed out"; }

if echo "$STREAM_LINE" | grep -q "data:"; then
  ok "Streaming returned SSE data lines"
else
  fail "Streaming response did not return SSE format: ${STREAM_LINE:0:200}"
fi

# ── Summary ───────────────────────────────────────────────────────────────────
echo ""
echo "=== Results: $PASS passed, $FAIL failed ==="
echo ""

if [ "$FAIL" -gt 0 ]; then
  exit 1
fi
