#!/bin/bash
# Fix permissions for Docker volumes
# This script fixes permissions for data, logs, and snapshots directories

set -e

echo "🔧 Fixing Docker volume permissions..."

# Fix data directory
if [ -d "./data" ]; then
    echo "📁 Fixing ./data permissions..."
    chmod -R 777 ./data
    echo "✅ ./data permissions fixed"
else
    echo "📁 Creating ./data directory..."
    mkdir -p ./data
    chmod -R 777 ./data
    echo "✅ ./data created with proper permissions"
fi

# Fix logs directory
if [ -d "./logs" ]; then
    echo "📁 Fixing ./logs permissions..."
    chmod -R 777 ./logs
    echo "✅ ./logs permissions fixed"
else
    echo "📁 Creating ./logs directory..."
    mkdir -p ./logs
    chmod -R 777 ./logs
    echo "✅ ./logs created with proper permissions"
fi

# Fix workspace-snapshots directory
if [ -d "./workspace-snapshots" ]; then
    echo "📁 Fixing ./workspace-snapshots permissions..."
    chmod -R 777 ./workspace-snapshots
    echo "✅ ./workspace-snapshots permissions fixed"
else
    echo "📁 Creating ./workspace-snapshots directory..."
    mkdir -p ./workspace-snapshots
    chmod -R 777 ./workspace-snapshots
    echo "✅ ./workspace-snapshots created with proper permissions"
fi

echo ""
echo "✅ All permissions fixed!"
echo "You can now restart the API container:"
echo "  docker compose restart api"
