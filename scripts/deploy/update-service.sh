#!/bin/bash

# Update Service Script
# This script updates the systemd service files with the new organized code structure

set -e

echo "============================================================"
echo "  Updating Systemd Services"
echo "============================================================"
echo ""

SERVICE_DIR="/etc/systemd/system"
PROJECT_DIR="/home/github/opencode-github-bridge"

# Check if running as root or with sudo
if [ "$EUID" -ne 0 ]; then 
    echo "⚠️  This script requires sudo privileges"
    echo "Please run: sudo $0"
    exit 1
fi

echo "📋 Updating service files..."
echo ""

# Update cursur-webhook.service
if [ -f "$PROJECT_DIR/services/cursur-webhook.service" ]; then
    echo "✅ Copying cursur-webhook.service..."
    cp "$PROJECT_DIR/services/cursur-webhook.service" "$SERVICE_DIR/cursur-webhook.service"
    echo "   → Updated: $SERVICE_DIR/cursur-webhook.service"
else
    echo "❌ Service file not found: $PROJECT_DIR/services/cursur-webhook.service"
    exit 1
fi

# Update opencode-bridge.service (if exists)
if [ -f "$PROJECT_DIR/services/opencode-bridge.service" ]; then
    echo "✅ Copying opencode-bridge.service..."
    cp "$PROJECT_DIR/services/opencode-bridge.service" "$SERVICE_DIR/opencode-bridge.service"
    echo "   → Updated: $SERVICE_DIR/opencode-bridge.service"
fi

echo ""
echo "🔄 Reloading systemd daemon..."
systemctl daemon-reload
echo "   → Systemd reloaded"

echo ""
echo "🔄 Restarting services..."
systemctl restart cursur-webhook 2>/dev/null || echo "   ⚠️  cursur-webhook service not running"
systemctl restart opencode-bridge 2>/dev/null || echo "   ⚠️  opencode-bridge service not running"

echo ""
echo "📊 Service status:"
systemctl status cursur-webhook --no-pager -l | head -10 || echo "   ⚠️  Could not get status"

echo ""
echo "============================================================"
echo "  Service Update Complete!"
echo "============================================================"
echo ""
echo "✅ Service files updated"
echo "✅ Systemd reloaded"
echo "✅ Services restarted"
echo ""
echo "To check service status:"
echo "  sudo systemctl status cursur-webhook"
echo ""
echo "To view logs:"
echo "  tail -f $PROJECT_DIR/webhook.log"
echo ""
