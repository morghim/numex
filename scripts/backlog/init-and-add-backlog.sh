#!/bin/bash
# Initialize project and add features to backlog

set -e

echo "🚀 Initializing morghim/numrh-development-platform project..."

# Get project ID from GitHub
PROJECT_ID=$(docker compose exec -T api bash -c "cd /app && gh project list --owner morghim --format json" | jq -r '.projects[] | select(.title | contains("numrh") or contains("development")) | .id' | head -1)

if [ -z "$PROJECT_ID" ]; then
  echo "⚠️  No GitHub Project found. Using first available project..."
  PROJECT_ID=$(docker compose exec -T api bash -c "cd /app && gh project list --owner morghim --format json" | jq -r '.projects[0].id')
fi

echo "📋 Using GitHub Project ID: $PROJECT_ID"

# Features to add
FEATURES=(
  "Enhanced Docker Compose Health Checks|Improve health check configurations for all services in docker-compose.yml to ensure better reliability and faster recovery from failures|enhancement,devops,docker"
  "API Authentication Improvements|Enhance API authentication middleware with better error handling, token refresh, and session management|enhancement,security,api"
  "Frontend Error Boundary Implementation|Add React error boundaries to catch and handle errors gracefully in the frontend application|enhancement,frontend,react"
  "Database Migration System Enhancement|Improve database migration system with rollback capabilities, version tracking, and automated testing|enhancement,database,migrations"
  "Temporal Workflow Monitoring Dashboard|Create a monitoring dashboard for Temporal workflows with metrics, logs, and performance analytics|enhancement,monitoring,temporal"
  "Multi-Project Workspace Management|Enhance workspace management to support multiple projects with better isolation and resource management|enhancement,workspace,multi-project"
  "Agent Performance Analytics|Add analytics and reporting for agent performance, task completion rates, and efficiency metrics|enhancement,analytics,agents"
  "GitHub Webhook Event Filtering|Implement intelligent filtering for GitHub webhook events to reduce unnecessary processing and improve performance|enhancement,webhooks,github"
  "Codebase Analysis Caching|Implement caching for codebase analysis results to improve performance for large repositories|enhancement,performance,caching"
  "End-to-End Testing Framework|Set up comprehensive end-to-end testing framework with automated test execution and reporting|enhancement,testing,e2e"
  "API Rate Limiting Improvements|Enhance API rate limiting with per-user limits, burst handling, and better error messages|enhancement,api,rate-limiting"
  "Workspace Snapshot Management UI|Create UI for managing workspace snapshots with search, filtering, and cleanup capabilities|enhancement,ui,workspace"
  "Real-time Task Status Updates|Implement WebSocket support for real-time task status updates in the frontend|enhancement,frontend,websocket"
  "Agent Capability Auto-Detection|Enhance agent setup to automatically detect and configure capabilities based on project structure|enhancement,agents,auto-detection"
  "Comprehensive Logging System|Implement structured logging with log levels, rotation, and centralized log aggregation|enhancement,logging,monitoring"
)

REPO="morghim/numrh-development-platform"
SUCCESS=0
ERROR=0

echo ""
echo "📝 Adding features to backlog..."
echo ""

for feature in "${FEATURES[@]}"; do
  IFS='|' read -r title description labels <<< "$feature"
  
  echo "📌 Adding: $title"
  
  # Create issue
  ISSUE_OUTPUT=$(docker compose exec -T api bash -c "cd /app && gh issue create --repo $REPO --title \"$title\" --body \"$description\" --label \"$labels\" 2>&1" || echo "ERROR")
  
  if [[ "$ISSUE_OUTPUT" == *"ERROR"* ]] || [[ "$ISSUE_OUTPUT" == *"error"* ]]; then
    echo "   ❌ Failed to create issue"
    ((ERROR++))
    continue
  fi
  
  # Extract issue number
  ISSUE_NUM=$(echo "$ISSUE_OUTPUT" | grep -oP 'issues/\K\d+' || echo "")
  
  if [ -z "$ISSUE_NUM" ]; then
    echo "   ⚠️  Could not extract issue number"
    ((ERROR++))
    continue
  fi
  
  echo "   ✅ Issue #$ISSUE_NUM created"
  
  # Add to project (this will automatically add to backlog if project has status field)
  docker compose exec -T api bash -c "cd /app && gh project item-add $PROJECT_ID --owner morghim --url https://github.com/$REPO/issues/$ISSUE_NUM 2>&1" > /dev/null || true
  
  # Set to backlog status
  ITEM_ID=$(docker compose exec -T api bash -c "cd /app && gh project item-list $PROJECT_ID --owner morghim --format json" | jq -r ".[] | select(.content.number == $ISSUE_NUM) | .id" | head -1)
  
  if [ -n "$ITEM_ID" ]; then
    # Get status field ID
    STATUS_FIELD_ID=$(docker compose exec -T api bash -c "cd /app && gh project view $PROJECT_ID --owner morghim --format json" | jq -r '.fields[] | select(.name == "Status") | .id' | head -1)
    
    if [ -n "$STATUS_FIELD_ID" ]; then
      # Get backlog option ID
      BACKLOG_OPTION_ID=$(docker compose exec -T api bash -c "cd /app && gh project view $PROJECT_ID --owner morghim --format json" | jq -r ".fields[] | select(.name == \"Status\") | .options[] | select(.name | ascii_downcase == \"backlog\" or ascii_downcase == \"todo\") | .id" | head -1)
      
      if [ -n "$BACKLOG_OPTION_ID" ]; then
        docker compose exec -T api bash -c "cd /app && gh project item-edit $PROJECT_ID --owner morghim --id $ITEM_ID --field-id $STATUS_FIELD_ID --single-select-option-id $BACKLOG_OPTION_ID 2>&1" > /dev/null || true
        echo "   ✅ Added to backlog"
      fi
    fi
  fi
  
  ((SUCCESS++))
  sleep 1  # Rate limiting
done

echo ""
echo "✅ Backlog update complete!"
echo "   Success: $SUCCESS/${#FEATURES[@]}"
if [ $ERROR -gt 0 ]; then
  echo "   Errors: $ERROR"
fi
