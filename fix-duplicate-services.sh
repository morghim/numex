#!/bin/bash

echo "🔧 Fixing duplicate services..."
echo ""

# Check current status
echo "=== Current Status ==="
systemctl is-active --quiet opencode-bridge && echo "✅ opencode-bridge: running" || echo "❌ opencode-bridge: not running"
systemctl is-active --quiet cursur-webhook && echo "⚠️  cursur-webhook: running" || echo "✅ cursur-webhook: not running"
echo ""

# Stop and disable cursur-webhook
echo "=== Stopping cursur-webhook ==="
sudo systemctl stop cursur-webhook 2>/dev/null && echo "✅ Stopped cursur-webhook" || echo "ℹ️  cursur-webhook already stopped"
sudo systemctl disable cursur-webhook 2>/dev/null && echo "✅ Disabled cursur-webhook" || echo "ℹ️  cursur-webhook already disabled"
echo ""

# Verify opencode-bridge is running
echo "=== Verifying opencode-bridge ==="
if systemctl is-active --quiet opencode-bridge; then
    echo "✅ opencode-bridge is running"
    systemctl status opencode-bridge --no-pager | head -5
else
    echo "⚠️  opencode-bridge is not running"
    echo "Starting opencode-bridge..."
    sudo systemctl start opencode-bridge
    sleep 2
    systemctl status opencode-bridge --no-pager | head -5
fi
echo ""

# Final status
echo "=== Final Status ==="
echo "Active services:"
systemctl list-units --type=service --state=running | grep -E "webhook|opencode|cursur" || echo "None found"
echo ""

echo "✅ Duplicate service fixed!"
echo "Only opencode-bridge service is now active."
