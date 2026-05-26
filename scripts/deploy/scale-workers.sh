#!/bin/bash
# Scale Temporal Workers Script
# Scales Temporal workers up or down based on demand

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
SERVICE_NAME="temporal-worker"

# Default number of workers
DEFAULT_WORKERS=3
MIN_WORKERS=1
MAX_WORKERS=10

usage() {
  cat << EOF
Usage: $0 [OPTIONS] [ACTION]

Scale Temporal workers for OpenCode Bridge

Actions:
  start [COUNT]     Start workers (default: $DEFAULT_WORKERS)
  stop [COUNT]      Stop workers
  scale [COUNT]     Scale to COUNT workers
  status            Show worker status
  restart [COUNT]   Restart workers

Options:
  -h, --help        Show this help message
  -m, --min COUNT   Minimum workers (default: $MIN_WORKERS)
  -x, --max COUNT   Maximum workers (default: $MAX_WORKERS)

Examples:
  $0 start              # Start 3 workers (default)
  $0 start 5             # Start 5 workers
  $0 scale 5             # Scale to 5 workers
  $0 stop                # Stop all workers
  $0 status              # Show status

EOF
}

get_active_workers() {
  local count=$(systemctl list-units --type=service --state=running 2>/dev/null | grep -c "${SERVICE_NAME}@" || echo "0")
  echo "$count" | tr -d '\n'
}

get_total_workers() {
  local count=$(systemctl list-units --type=service --all 2>/dev/null | grep -c "${SERVICE_NAME}@" || echo "0")
  echo "$count" | tr -d '\n'
}

start_workers() {
  local count=${1:-$DEFAULT_WORKERS}
  
  if [ "$count" -lt "$MIN_WORKERS" ]; then
    echo "❌ Error: Minimum $MIN_WORKERS workers required"
    exit 1
  fi
  
  if [ "$count" -gt "$MAX_WORKERS" ]; then
    echo "❌ Error: Maximum $MAX_WORKERS workers allowed"
    exit 1
  fi
  
  echo "🚀 Starting $count Temporal worker(s)..."
  
  for i in $(seq 1 "$count"); do
    if systemctl is-active --quiet "${SERVICE_NAME}@${i}.service"; then
      echo "   Worker $i already running"
    else
      systemctl start "${SERVICE_NAME}@${i}.service" && \
        echo "   ✅ Worker $i started" || \
        echo "   ❌ Failed to start worker $i"
    fi
  done
  
  echo "✅ Started $count worker(s)"
}

stop_workers() {
  local count=${1:-$(get_active_workers)}
  
  if [ "$count" -eq "0" ]; then
    echo "ℹ️  No active workers to stop"
    return
  fi
  
  echo "🛑 Stopping $count Temporal worker(s)..."
  
  for i in $(seq 1 "$count"); do
    if systemctl is-active --quiet "${SERVICE_NAME}@${i}.service"; then
      systemctl stop "${SERVICE_NAME}@${i}.service" && \
        echo "   ✅ Worker $i stopped" || \
        echo "   ❌ Failed to stop worker $i"
    else
      echo "   Worker $i not running"
    fi
  done
  
  echo "✅ Stopped workers"
}

scale_workers() {
  local target_count=$1
  
  if [ -z "$target_count" ]; then
    echo "❌ Error: Target count required for scale action"
    usage
    exit 1
  fi
  
  if [ "$target_count" -lt "$MIN_WORKERS" ]; then
    echo "❌ Error: Minimum $MIN_WORKERS workers required"
    exit 1
  fi
  
  if [ "$target_count" -gt "$MAX_WORKERS" ]; then
    echo "❌ Error: Maximum $MAX_WORKERS workers allowed"
    exit 1
  fi
  
  local current_count=$(get_active_workers)
  
  if [ "$target_count" -eq "$current_count" ]; then
    echo "ℹ️  Already at $current_count workers"
    return
  fi
  
  echo "📊 Scaling workers: $current_count → $target_count"
  
  if [ "$target_count" -gt "$current_count" ]; then
    # Scale up
    local diff=$((target_count - current_count))
    echo "   Scaling up by $diff worker(s)..."
    for i in $(seq $((current_count + 1)) "$target_count"); do
      systemctl start "${SERVICE_NAME}@${i}.service" && \
        echo "   ✅ Worker $i started" || \
        echo "   ❌ Failed to start worker $i"
    done
  else
    # Scale down
    local diff=$((current_count - target_count))
    echo "   Scaling down by $diff worker(s)..."
    for i in $(seq $((target_count + 1)) "$current_count"); do
      systemctl stop "${SERVICE_NAME}@${i}.service" && \
        echo "   ✅ Worker $i stopped" || \
        echo "   ❌ Failed to stop worker $i"
    done
  fi
  
  echo "✅ Scaled to $target_count worker(s)"
}

show_status() {
  local active=$(get_active_workers)
  local total=$(get_total_workers)
  
  echo "📊 Temporal Worker Status"
  echo "   Active: $active"
  echo "   Total: $total"
  echo ""
  echo "Worker Instances:"
  
  for i in $(seq 1 "$total"); do
    if systemctl is-active --quiet "${SERVICE_NAME}@${i}.service"; then
      local status=$(systemctl is-active "${SERVICE_NAME}@${i}.service")
      echo "   Worker $i: ✅ $status"
    else
      echo "   Worker $i: ❌ inactive"
    fi
  done
  
  # Show recent logs
  echo ""
  echo "Recent logs (last 5 lines per worker):"
  for i in $(seq 1 "$active"); do
    if systemctl is-active --quiet "${SERVICE_NAME}@${i}.service"; then
      echo ""
      echo "Worker $i:"
      journalctl -u "${SERVICE_NAME}@${i}.service" -n 5 --no-pager || true
    fi
  done
}

restart_workers() {
  local count=${1:-$(get_active_workers)}
  
  echo "🔄 Restarting $count Temporal worker(s)..."
  stop_workers "$count"
  sleep 2
  start_workers "$count"
}

# Parse arguments
ACTION=""
COUNT=""
MIN_WORKERS=$MIN_WORKERS
MAX_WORKERS=$MAX_WORKERS

while [[ $# -gt 0 ]]; do
  case $1 in
    -h|--help)
      usage
      exit 0
      ;;
    -m|--min)
      MIN_WORKERS="$2"
      shift 2
      ;;
    -x|--max)
      MAX_WORKERS="$2"
      shift 2
      ;;
    start|stop|scale|status|restart)
      ACTION="$1"
      if [[ "$1" == "scale" ]] && [[ -n "$2" ]] && [[ "$2" =~ ^[0-9]+$ ]]; then
        COUNT="$2"
        shift 2
      elif [[ -n "$2" ]] && [[ "$2" =~ ^[0-9]+$ ]]; then
        COUNT="$2"
        shift 2
      else
        shift
      fi
      ;;
    *)
      if [[ "$1" =~ ^[0-9]+$ ]] && [[ -z "$COUNT" ]]; then
        COUNT="$1"
      else
        echo "❌ Unknown option: $1"
        usage
        exit 1
      fi
      shift
      ;;
  esac
done

# Execute action
case "$ACTION" in
  start)
    start_workers "$COUNT"
    ;;
  stop)
    stop_workers "$COUNT"
    ;;
  scale)
    scale_workers "$COUNT"
    ;;
  status)
    show_status
    ;;
  restart)
    restart_workers "$COUNT"
    ;;
  "")
    echo "❌ Error: Action required"
    usage
    exit 1
    ;;
  *)
    echo "❌ Error: Unknown action: $ACTION"
    usage
    exit 1
    ;;
esac
