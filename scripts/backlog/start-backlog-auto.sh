#!/bin/bash
# Start Auto Backlog Processor
# This script starts the automatic backlog processor that will continuously work on backlog items

set -e

echo "🚀 Starting Auto Backlog Processor..."
echo ""

# Check if running in Docker
if [ -f /.dockerenv ] || [ -n "$DOCKER_CONTAINER" ]; then
    echo "📦 Running in Docker container"
    cd /app
    
    # Start the processor
    npx tsx scripts/auto-backlog-processor.ts
else
    echo "🖥️  Running on host"
    cd "$(dirname "$0")/.."
    
    # Start the processor
    npx tsx scripts/auto-backlog-processor.ts
fi
