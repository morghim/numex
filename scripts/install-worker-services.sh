#!/bin/bash
# Install Temporal Worker Services Script
# Installs and configures systemd services for scaling workers

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
SERVICE_FILE="temporal-worker@.service"
SERVICE_PATH="$PROJECT_DIR/services/$SERVICE_FILE"
SYSTEMD_PATH="/etc/systemd/system/$SERVICE_FILE"

echo "🔧 Installing Temporal Worker Services..."
echo ""

# Check if running as root
if [ "$EUID" -ne 0 ]; then
  echo "❌ This script must be run as root (use sudo)"
  exit 1
fi

# Check if service file exists
if [ ! -f "$SERVICE_PATH" ]; then
  echo "❌ Service file not found: $SERVICE_PATH"
  exit 1
fi

# Copy service file
echo "📋 Copying service file..."
cp "$SERVICE_PATH" "$SYSTEMD_PATH"
echo "   ✅ Copied to $SYSTEMD_PATH"

# Reload systemd
echo "🔄 Reloading systemd daemon..."
systemctl daemon-reload
echo "   ✅ Systemd reloaded"

# Enable service template (not individual instances)
echo "⚙️  Service template installed"
echo ""
echo "✅ Installation complete!"
echo ""
echo "Next steps:"
echo "  1. Start workers: ./scripts/scale-workers.sh start 3"
echo "  2. Check status: ./scripts/scale-workers.sh status"
echo "  3. Scale workers: ./scripts/scale-workers.sh scale 5"
echo ""
echo "Or manually:"
echo "  sudo systemctl start temporal-worker@1.service"
echo "  sudo systemctl enable temporal-worker@1.service"
