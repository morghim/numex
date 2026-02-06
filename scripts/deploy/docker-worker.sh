#!/bin/bash
# Docker Worker Management Script
# Script to manage Temporal Worker Docker container

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

cd "$PROJECT_DIR"

case "${1:-help}" in
  start|up)
    echo "🚀 Starting Temporal Worker container..."
    docker compose up -d --build temporal-worker
    echo "✅ Worker started"
    echo ""
    echo "📋 View logs: docker compose logs -f temporal-worker"
    echo "📊 Check status: docker compose ps temporal-worker"
    ;;
  
  stop|down)
    echo "🛑 Stopping Temporal Worker container..."
    docker compose stop temporal-worker
    echo "✅ Worker stopped"
    ;;
  
  restart)
    echo "🔄 Restarting Temporal Worker container..."
    docker compose restart temporal-worker
    echo "✅ Worker restarted"
    ;;
  
  logs)
    echo "📋 Showing Temporal Worker logs..."
    docker compose logs -f temporal-worker
    ;;
  
  status|ps)
    echo "📊 Temporal Worker status:"
    docker compose ps temporal-worker
    echo ""
    echo "📋 All Temporal services:"
    docker compose ps | grep -E "(temporal|postgresql)"
    ;;
  
  build)
    echo "🔨 Building Temporal Worker image..."
    docker compose build --no-cache temporal-worker
    echo "✅ Build complete"
    ;;
  
  rebuild)
    echo "🔨 Rebuilding Temporal Worker..."
    docker compose build --no-cache temporal-worker
    docker compose up -d temporal-worker
    echo "✅ Rebuild and restart complete"
    ;;
  
  shell|exec)
    echo "🐚 Opening shell in Temporal Worker container..."
    docker compose exec temporal-worker sh
    ;;
  
  health)
    echo "🏥 Checking Temporal Worker health..."
    docker compose exec temporal-worker node -e "console.log('Worker container is running')" || echo "❌ Worker not responding"
    echo ""
    echo "📊 Container status:"
    docker compose ps temporal-worker
    ;;
  
  help|--help|-h)
    echo "Docker Worker Management Script"
    echo ""
    echo "Usage: $0 [command]"
    echo ""
    echo "Commands:"
    echo "  start, up      - Start worker container"
    echo "  stop, down     - Stop worker container"
    echo "  restart        - Restart worker container"
    echo "  logs           - Show worker logs (follow)"
    echo "  status, ps     - Show worker status"
    echo "  build          - Build worker image"
    echo "  rebuild        - Rebuild and restart worker"
    echo "  shell, exec    - Open shell in container"
    echo "  health         - Check worker health"
    echo "  help           - Show this help"
    echo ""
    echo "Examples:"
    echo "  $0 start       # Start worker"
    echo "  $0 logs        # View logs"
    echo "  $0 rebuild     # Rebuild after code changes"
    ;;
  
  *)
    echo "❌ Unknown command: $1"
    echo "Run '$0 help' for usage"
    exit 1
    ;;
esac
