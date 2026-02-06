#!/bin/bash
# Test script to monitor MCP tool detection
# Script لمراقبة اكتشاف أدوات MCP

LOG_FILE="${1:-webhook.log}"
echo "🔍 Monitoring MCP tool detection in: $LOG_FILE"
echo "📊 Looking for MCP tool calls and filtered false positives..."
echo ""

# Monitor for MCP tool detection patterns
tail -f "$LOG_FILE" 2>/dev/null | grep --line-buffered -E "\[MCP Tool Call\]|\[Filtered\]|Agent is calling PR review|did NOT call pull_request_review" | while read line; do
  timestamp=$(date '+%H:%M:%S')
  
  if echo "$line" | grep -q "\[Filtered\]"; then
    echo "[$timestamp] ⚠️  $line"
  elif echo "$line" | grep -q "Agent is calling PR review"; then
    echo "[$timestamp] ✅ $line"
  elif echo "$line" | grep -q "did NOT call pull_request_review"; then
    echo "[$timestamp] ❌ $line"
  elif echo "$line" | grep -q "\[MCP Tool Call\]"; then
    echo "[$timestamp] 🔧 $line"
  fi
done
