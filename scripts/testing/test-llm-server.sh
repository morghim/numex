#!/usr/bin/env bash
# test-llm-server.sh — smoke-test the Dockerfile.llm container
#
# Usage:
#   ./scripts/testing/test-llm-server.sh [BASE_URL]
#
# Default BASE_URL: http://localhost:8080
# Example against Docker Compose service:
#   LOCAL_MODEL_BASE_URL=http://llm:8080/v1 ./scripts/testing/test-llm-server.sh http://llm:8080

set -euo pipefail

BASE_URL="${1:-${LOCAL_MODEL_BASE_URL:-http://localhost:8080}}"
BASE_URL="${BASE_URL%/v1}"   # strip trailing /v1 if present

PASS=0
FAIL=0

ok()   { echo "  PASS: $*"; ((PASS++)) || true; }
fail() { echo "  FAIL: $*"; ((FAIL++)) || true; }

echo ""
echo "=== LLM Server Smoke Test ==="
echo "    Target: $BASE_URL"
echo ""

# ── 1. Health endpoint ────────────────────────────────────────────────────────
echo "1. Health check ($BASE_URL/health)"
HEALTH=$(curl -fsS --max-time 10 "$BASE_URL/health" 2>&1) || { fail "Health endpoint unreachable: $HEALTH"; FAIL=$((FAIL+1)); }
if echo "$HEALTH" | grep -q '"status"'; then
  ok "Health endpoint returned JSON with 'status' field"
else
  fail "Health response missing 'status': $HEALTH"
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
  -d '{
    "model": "Qwen3-Coder-Next",
    "messages": [{"role": "user", "content": "Reply with the single word: READY"}],
    "max_tokens": 10,
    "temperature": 0
  }' \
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
  -d '{
    "model": "Qwen3-Coder-Next",
    "messages": [{"role": "user", "content": "Say: OK"}],
    "max_tokens": 5,
    "stream": true
  }' \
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
