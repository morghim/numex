#!/bin/bash

# Script to install and enable the cursur-webhook and gh-webhook-forward systemd services

set -e

SERVICE_DIR="/etc/systemd/system"
PROJECT_DIR="/home/github/opencode-github-bridge"

echo "🔧 Installing systemd services..."

# Function to install a service
install_service() {
    local SERVICE_NAME=$1
    local SERVICE_FILE=$2
    
    echo ""
    echo "📋 Installing $SERVICE_NAME..."
    
    # Check if service file exists
    if [ ! -f "$PROJECT_DIR/$SERVICE_FILE" ]; then
        echo "❌ Service file not found: $PROJECT_DIR/$SERVICE_FILE"
        return 1
    fi
    
    # Copy service file to systemd directory
    echo "📋 Copying service file to $SERVICE_DIR..."
    cp "$PROJECT_DIR/$SERVICE_FILE" "$SERVICE_DIR/$SERVICE_NAME.service"
    
    # Reload systemd daemon
    echo "🔄 Reloading systemd daemon..."
    systemctl daemon-reload
    
    # Enable service to start on boot
    echo "✅ Enabling service to start on boot..."
    systemctl enable "$SERVICE_NAME.service"
    
    # Check if service is already running, stop it first
    if systemctl is-active --quiet "$SERVICE_NAME.service"; then
        echo "⏹️  Stopping existing service..."
        systemctl stop "$SERVICE_NAME.service"
    fi
    
    # Start the service
    echo "🚀 Starting $SERVICE_NAME service..."
    systemctl start "$SERVICE_NAME.service"
    
    # Check status
    echo ""
    echo "📊 $SERVICE_NAME status:"
    systemctl status "$SERVICE_NAME.service" --no-pager -l | head -15
}

# Install cursur-webhook service
install_service "cursur-webhook" "cursur-webhook.service"

# Install gh-webhook-forward service
install_service "gh-webhook-forward" "gh-webhook-forward.service"

echo ""
echo "✅ All services installed and started!"
echo ""
echo "Useful commands:"
echo "  sudo systemctl status cursur-webhook         # Check webhook service"
echo "  sudo systemctl status gh-webhook-forward     # Check webhook forward service"
echo "  sudo systemctl restart cursur-webhook         # Restart webhook service"
echo "  sudo systemctl restart gh-webhook-forward    # Restart forward service"
echo "  sudo journalctl -u cursur-webhook -f         # View webhook logs (follow mode)"
echo "  sudo journalctl -u gh-webhook-forward -f     # View forward logs (follow mode)"

# Check if running as root
if [ "$EUID" -ne 0 ]; then 
    echo "❌ Please run as root (use sudo)"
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

# Reload systemd daemon
echo "🔄 Reloading systemd daemon..."
systemctl daemon-reload

# Enable service to start on boot
echo "✅ Enabling service to start on boot..."
systemctl enable "$SERVICE_NAME.service"

# Check if service is already running, stop it first
if systemctl is-active --quiet "$SERVICE_NAME.service"; then
    echo "⏹️  Stopping existing service..."
    systemctl stop "$SERVICE_NAME.service"
fi

# Start the service
echo "🚀 Starting $SERVICE_NAME service..."
systemctl start "$SERVICE_NAME.service"

# Check status
echo ""
echo "📊 Service status:"
systemctl status "$SERVICE_NAME.service" --no-pager -l

echo ""
echo "✅ Service installed and started!"
echo ""
echo "Useful commands:"
echo "  sudo systemctl status $SERVICE_NAME    # Check status"
echo "  sudo systemctl restart $SERVICE_NAME   # Restart service"
echo "  sudo systemctl stop $SERVICE_NAME      # Stop service"
echo "  sudo systemctl start $SERVICE_NAME     # Start service"
echo "  sudo journalctl -u $SERVICE_NAME -f   # View logs (follow mode)"
echo "  sudo systemctl disable $SERVICE_NAME   # Disable auto-start"
