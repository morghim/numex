#!/bin/bash

echo "🔍 Finding running webhook service commands..."
echo ""

# Method 1: Check ps output
echo "=== Method 1: Process List ==="
ps aux | grep -E "tsx.*webhook|npm.*webhook" | grep -v grep
echo ""

# Method 2: Get full command line
echo "=== Method 2: Full Command Line ==="
WEBHOOK_PID=$(pgrep -f "tsx.*webhook" | head -1)
if [ -n "$WEBHOOK_PID" ]; then
    echo "PID: $WEBHOOK_PID"
    ps -p $WEBHOOK_PID -o pid,cmd --no-headers 2>/dev/null || echo "Process not found"
    echo ""
    echo "Full command from /proc:"
    cat /proc/$WEBHOOK_PID/cmdline 2>/dev/null | tr '\0' ' ' || echo "Cannot read"
    echo ""
else
    echo "No webhook process found"
    echo ""
fi

# Method 3: Check systemd service
echo "=== Method 3: Systemd Service ==="
if systemctl is-active --quiet opencode-bridge 2>/dev/null; then
    echo "Service: opencode-bridge"
    systemctl show opencode-bridge --property=ExecStart 2>/dev/null
    echo ""
elif systemctl is-active --quiet cursur-webhook 2>/dev/null; then
    echo "Service: cursur-webhook"
    systemctl show cursur-webhook --property=ExecStart 2>/dev/null
    echo ""
else
    echo "No active systemd service found"
    echo ""
fi

# Method 4: Check port
echo "=== Method 4: Process Using Port 8081 ==="
lsof -i :8081 2>/dev/null | head -3
echo ""

# Method 5: Check environment
echo "=== Method 5: Environment Variables ==="
if [ -n "$WEBHOOK_PID" ]; then
    echo "PORT: $(cat /proc/$WEBHOOK_PID/environ 2>/dev/null | tr '\0' '\n' | grep ^PORT= || echo 'Not set')"
    echo "WORKSPACE_PATH: $(cat /proc/$WEBHOOK_PID/environ 2>/dev/null | tr '\0' '\n' | grep ^WORKSPACE_PATH= || echo 'Not set')"
fi
