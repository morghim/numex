#!/bin/bash

echo "🛑 Stopping webhook services..."

# Stop webhook server
if pkill -f "tsx src/webhook.ts"; then
    echo "✅ Webhook server stopped"
else
    echo "ℹ️ Webhook server not running"
fi

# Stop npm webhook
if pkill -f "npm.*webhook"; then
    echo "✅ NPM webhook stopped"
else
    echo "ℹ️ NPM webhook not running"
fi

# Stop gh webhook forward
if pkill -f "gh webhook forward"; then
    echo "✅ GH webhook forward stopped"
else
    echo "ℹ️ GH webhook forward not running"
fi

# Stop systemd services (if running)
if systemctl is-active --quiet cursur-webhook 2>/dev/null; then
    sudo systemctl stop cursur-webhook && echo "✅ Systemd cursur-webhook service stopped"
fi

if systemctl is-active --quiet opencode-bridge 2>/dev/null; then
    sudo systemctl stop opencode-bridge && echo "✅ Systemd opencode-bridge service stopped"
fi

if systemctl is-active --quiet gh-webhook-forward 2>/dev/null; then
    sudo systemctl stop gh-webhook-forward && echo "✅ Systemd gh-webhook-forward service stopped"
fi

# Verify all stopped
echo ""
echo "🔍 Checking for remaining processes..."
REMAINING=$(ps aux | grep -E "tsx.*webhook|npm.*webhook|gh webhook" | grep -v grep | wc -l)
if [ "$REMAINING" -eq 0 ]; then
    echo "✅ All webhook services stopped"
else
    echo "⚠️ Some processes may still be running:"
    ps aux | grep -E "tsx.*webhook|npm.*webhook|gh webhook" | grep -v grep
fi
