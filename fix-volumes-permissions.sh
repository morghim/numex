#!/bin/bash
# Fix permissions for Docker named volumes
# This script ensures volumes have proper permissions

set -e

echo "🔧 Fixing Docker volume permissions..."

# Stop containers
echo "📦 Stopping containers..."
docker compose down

# Remove existing volumes (optional - uncomment if you want to start fresh)
# echo "🗑️  Removing old volumes..."
# docker volume rm numrh-development-platform_api-workspace 2>/dev/null || true
# docker volume rm numrh-development-platform_worker-workspace 2>/dev/null || true
# docker volume rm numrh-development-platform_webhook-workspace 2>/dev/null || true

# Create volumes with proper initialization
echo "📁 Initializing volumes with proper permissions..."

# Initialize API workspace volume
docker run --rm \
  -v numrh-development-platform_api-workspace:/workspace \
  alpine sh -c "mkdir -p /workspace && chmod -R 777 /workspace"

# Initialize worker workspace volume
docker run --rm \
  -v numrh-development-platform_worker-workspace:/workspace \
  alpine sh -c "mkdir -p /workspace && chmod -R 777 /workspace"

# Initialize webhook workspace volume
docker run --rm \
  -v numrh-development-platform_webhook-workspace:/workspace \
  alpine sh -c "mkdir -p /workspace && chmod -R 777 /workspace"

# Initialize data volumes
docker run --rm \
  -v numrh-development-platform_api-data:/data \
  alpine sh -c "mkdir -p /data && chmod -R 777 /data"

docker run --rm \
  -v numrh-development-platform_webhook-data:/data \
  alpine sh -c "mkdir -p /data && chmod -R 777 /data"

echo ""
echo "✅ Volumes initialized with proper permissions!"
echo ""
echo "🚀 Starting containers..."
docker compose up -d

echo ""
echo "✅ Done! Containers are starting..."
echo "Check logs with: docker compose logs -f api"
