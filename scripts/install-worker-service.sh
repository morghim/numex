#!/bin/bash

# Script to install and enable the temporal-worker systemd service

set -e

SERVICE_DIR="/etc/systemd/system"
PROJECT_DIR="/home/github/opencode-github-bridge"
SERVICE_NAME="temporal-worker"
SERVICE_FILE="services/temporal-worker.service"

echo "🔧 Installing Temporal Worker systemd service..."
echo ""

# Check if running as root
if [ "$EUID" -ne 0 ]; then 
    echo "❌ Please run as root (use sudo)"
    echo "   Run: sudo $0"
    exit 1
fi

# Check if service file exists
if [ ! -f "$PROJECT_DIR/$SERVICE_FILE" ]; then
    echo "❌ Service file not found: $PROJECT_DIR/$SERVICE_FILE"
    exit 1
fi

# Copy service file to systemd directory
echo "📋 Copying service file to $SERVICE_DIR..."
cp "$PROJECT_DIR/$SERVICE_FILE" "$SERVICE_DIR/$SERVICE_NAME.service"
echo "   ✅ Copied: $SERVICE_DIR/$SERVICE_NAME.service"

# Reload systemd daemon
echo ""
echo "🔄 Reloading systemd daemon..."
systemctl daemon-reload
echo "   ✅ Systemd reloaded"

# Enable service to start on boot
echo ""
echo "✅ Enabling service to start on boot..."
systemctl enable "$SERVICE_NAME.service"
echo "   ✅ Service enabled"

# Check if service is already running, stop it first
if systemctl is-active --quiet "$SERVICE_NAME.service"; then
    echo "⏹️  Stopping existing service..."
    systemctl stop "$SERVICE_NAME.service"
fi

# Start the service
echo ""
echo "🚀 Starting $SERVICE_NAME service..."
systemctl start "$SERVICE_NAME.service"
echo "   ✅ Service started"

# Check status
echo ""
echo "📊 Service status:"
systemctl status "$SERVICE_NAME.service" --no-pager -l | head -20

echo ""
echo "============================================================"
echo "  ✅ Temporal Worker Service Installed Successfully!"
echo "============================================================"
echo ""
echo "Useful commands:"
echo "  sudo systemctl status temporal-worker         # Check service status"
echo "  sudo systemctl restart temporal-worker        # Restart service"
echo "  sudo systemctl stop temporal-worker           # Stop service"
echo "  sudo systemctl start temporal-worker          # Start service"
echo "  sudo journalctl -u temporal-worker -f       # View logs (follow mode)"
echo "  sudo journalctl -u temporal-worker -n 100    # View last 100 log lines"
echo "  sudo systemctl disable temporal-worker        # Disable auto-start"
echo "  sudo systemctl enable temporal-worker         # Enable auto-start"
echo ""
