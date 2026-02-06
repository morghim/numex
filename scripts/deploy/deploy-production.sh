#!/bin/bash
# Production Deployment Script
# Deploys OpenCode GitHub Bridge to production with zero-downtime

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${GREEN}🚀 OpenCode GitHub Bridge - Production Deployment${NC}"
echo "=================================================="
echo ""

# Configuration
DEPLOY_DIR="${DEPLOY_DIR:-/opt/opencode-github-bridge}"
BACKUP_DIR="${BACKUP_DIR:-/opt/backups/opencode-github-bridge}"
COMPOSE_FILE="docker-compose.prod.yml"

# Functions
log_info() {
    echo -e "${GREEN}ℹ️  $1${NC}"
}

log_warn() {
    echo -e "${YELLOW}⚠️  $1${NC}"
}

log_error() {
    echo -e "${RED}❌ $1${NC}"
}

check_prerequisites() {
    log_info "Checking prerequisites..."
    
    if ! command -v docker &> /dev/null; then
        log_error "Docker is not installed"
        exit 1
    fi
    
    if ! command -v docker-compose &> /dev/null; then
        log_error "Docker Compose is not installed"
        exit 1
    fi
    
    if [ ! -f "$DEPLOY_DIR/.env" ]; then
        log_error ".env file not found in $DEPLOY_DIR"
        exit 1
    fi
    
    log_info "Prerequisites check passed ✅"
}

backup_current() {
    log_info "Creating backup of current deployment..."
    
    BACKUP_NAME="backup-$(date +%Y%m%d-%H%M%S)"
    mkdir -p "$BACKUP_DIR/$BACKUP_NAME"
    
    # Backup configuration
    cp "$DEPLOY_DIR/.env" "$BACKUP_DIR/$BACKUP_NAME/" || true
    cp "$DEPLOY_DIR/docker-compose.yml" "$BACKUP_DIR/$BACKUP_NAME/" || true
    
    # Backup database
    docker-compose -f "$DEPLOY_DIR/docker-compose.yml" exec -T postgresql \
        pg_dump -U temporal temporal > "$BACKUP_DIR/$BACKUP_NAME/database.sql" || true
    
    log_info "Backup created at $BACKUP_DIR/$BACKUP_NAME ✅"
}

pull_latest_images() {
    log_info "Pulling latest Docker images..."
    
    cd "$DEPLOY_DIR"
    docker-compose -f "$COMPOSE_FILE" pull
    
    log_info "Images pulled successfully ✅"
}

run_migrations() {
    log_info "Running database migrations..."
    
    cd "$DEPLOY_DIR"
    docker-compose -f "$COMPOSE_FILE" run --rm webhook npm run migrate || {
        log_warn "No migrations to run or migration failed"
    }
    
    log_info "Migrations completed ✅"
}

deploy_services() {
    log_info "Deploying services with zero-downtime..."
    
    cd "$DEPLOY_DIR"
    
    # Deploy with rolling update
    docker-compose -f "$COMPOSE_FILE" up -d --remove-orphans --no-deps webhook
    sleep 5
    
    docker-compose -f "$COMPOSE_FILE" up -d --remove-orphans --no-deps temporal-worker
    sleep 5
    
    docker-compose -f "$COMPOSE_FILE" up -d --remove-orphans
    
    log_info "Services deployed ✅"
}

health_check() {
    log_info "Running health checks..."
    
    # Wait for services to start
    sleep 15
    
    # Check webhook health
    if curl -f http://localhost:8081/health > /dev/null 2>&1; then
        log_info "Webhook service is healthy ✅"
    else
        log_error "Webhook service health check failed"
        return 1
    fi
    
    # Check Temporal health
    if docker exec opencode-temporal tctl --address localhost:7233 cluster health > /dev/null 2>&1; then
        log_info "Temporal service is healthy ✅"
    else
        log_warn "Temporal health check failed (may still be starting)"
    fi
    
    log_info "Health checks completed ✅"
}

cleanup_old_images() {
    log_info "Cleaning up old Docker images..."
    
    # Remove dangling images
    docker image prune -f
    
    # Remove old images (older than 7 days)
    docker image prune -af --filter "until=168h"
    
    log_info "Cleanup completed ✅"
}

rollback() {
    log_error "Deployment failed, rolling back..."
    
    # Find latest backup
    LATEST_BACKUP=$(ls -t "$BACKUP_DIR" | head -1)
    
    if [ -z "$LATEST_BACKUP" ]; then
        log_error "No backup found for rollback"
        exit 1
    fi
    
    log_info "Rolling back to $LATEST_BACKUP"
    
    cd "$DEPLOY_DIR"
    docker-compose -f "$COMPOSE_FILE" down
    
    # Restore configuration
    cp "$BACKUP_DIR/$LATEST_BACKUP/.env" "$DEPLOY_DIR/" || true
    
    # Restore database
    if [ -f "$BACKUP_DIR/$LATEST_BACKUP/database.sql" ]; then
        docker-compose -f "$COMPOSE_FILE" up -d postgresql
        sleep 10
        cat "$BACKUP_DIR/$LATEST_BACKUP/database.sql" | \
            docker-compose -f "$COMPOSE_FILE" exec -T postgresql \
            psql -U temporal temporal
    fi
    
    # Start services
    docker-compose -f "$COMPOSE_FILE" up -d
    
    log_info "Rollback completed"
    exit 1
}

# Main deployment flow
main() {
    log_info "Starting deployment at $(date)"
    
    # Check prerequisites
    check_prerequisites
    
    # Create backup
    backup_current || log_warn "Backup failed, continuing anyway"
    
    # Pull latest images
    pull_latest_images || {
        log_error "Failed to pull images"
        exit 1
    }
    
    # Run migrations
    run_migrations || log_warn "Migration step had issues, continuing"
    
    # Deploy services
    deploy_services || {
        rollback
    }
    
    # Health check
    health_check || {
        rollback
    }
    
    # Cleanup
    cleanup_old_images || log_warn "Cleanup had issues, not critical"
    
    echo ""
    echo -e "${GREEN}============================================${NC}"
    echo -e "${GREEN}✅ Deployment completed successfully!${NC}"
    echo -e "${GREEN}============================================${NC}"
    echo ""
    echo "Services running:"
    echo "  - Webhook + UI: http://localhost:8081"
    echo "  - Temporal UI: http://localhost:8080"
    echo "  - Health: http://localhost:8081/health"
    echo ""
    echo "View logs:"
    echo "  docker-compose -f $COMPOSE_FILE logs -f"
    echo ""
}

# Trap errors and rollback
trap rollback ERR

# Run main deployment
main "$@"
