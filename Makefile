# Makefile for OpenCode GitHub Bridge
# Provides convenient commands for development and production

.PHONY: help build up down logs restart clean deploy backup health monitor

# Default target
.DEFAULT_GOAL := help

# Variables
COMPOSE_FILE ?= docker-compose.prod.yml
COMPOSE_DEV_FILE ?= docker-compose.yml

# Help command
help: ## Show this help message
	@echo "OpenCode GitHub Bridge - Available Commands"
	@echo "============================================"
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | sort | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-20s\033[0m %s\n", $$1, $$2}'

# Development commands
dev: ## Start development environment
	npm run webhook:dev

install: ## Install dependencies
	npm ci
	cd frontend && npm ci

build: ## Build TypeScript and frontend
	npm run build
	npm run build:ui

# Production Docker commands
up: ## Start production services
	docker-compose -f $(COMPOSE_FILE) up -d

down: ## Stop production services
	docker-compose -f $(COMPOSE_FILE) down

restart: ## Restart production services
	docker-compose -f $(COMPOSE_FILE) restart

logs: ## View logs (all services)
	docker-compose -f $(COMPOSE_FILE) logs -f

logs-webhook: ## View webhook logs
	docker-compose -f $(COMPOSE_FILE) logs -f webhook

logs-worker: ## View worker logs
	docker-compose -f $(COMPOSE_FILE) logs -f temporal-worker

logs-temporal: ## View Temporal logs
	docker-compose -f $(COMPOSE_FILE) logs -f temporal

ps: ## Show running services
	docker-compose -f $(COMPOSE_FILE) ps

# Deployment commands
deploy: ## Deploy to production with zero-downtime
	bash scripts/deploy-production.sh

deploy-quick: ## Quick deploy (pull and restart)
	docker-compose -f $(COMPOSE_FILE) pull
	docker-compose -f $(COMPOSE_FILE) up -d --remove-orphans

# Database commands
db-backup: ## Backup production database
	bash scripts/backup-production.sh

db-restore: ## Restore database from backup (requires BACKUP_NAME)
	@if [ -z "$(BACKUP_NAME)" ]; then echo "Error: BACKUP_NAME not set. Usage: make db-restore BACKUP_NAME=backup-20240101-120000"; exit 1; fi
	gunzip -c /opt/backups/opencode-github-bridge/$(BACKUP_NAME)/database.sql.gz | \
		docker exec -i opencode-postgresql psql -U temporal temporal

db-migrate: ## Run database migrations
	docker-compose -f $(COMPOSE_FILE) run --rm webhook npm run migrate

# Monitoring commands
health: ## Check service health
	bash scripts/monitor-health.sh

monitor: ## Monitor resource usage (real-time)
	docker stats opencode-webhook opencode-worker opencode-temporal opencode-postgresql

# Maintenance commands
clean: ## Clean up Docker resources
	docker-compose -f $(COMPOSE_FILE) down -v
	docker image prune -af --filter "until=168h"
	docker volume prune -f

clean-logs: ## Clean old log files
	find ./logs -name "*.log" -mtime +30 -delete

clean-snapshots: ## Clean old snapshots
	npm run cleanup:snapshots

# Build Docker images locally
build-images: ## Build Docker images locally
	docker build -t opencode-webhook:latest -f Dockerfile .
	docker build -t opencode-worker:latest -f Dockerfile.worker .

# Testing commands
test: ## Run tests
	npm test

test-webhook: ## Test webhook endpoint
	bash tests/test_webhook.sh

# Configuration commands
check-env: ## Check environment configuration
	@echo "Checking .env file..."
	@if [ -f .env ]; then \
		echo "✅ .env file exists"; \
		echo ""; \
		echo "Required variables:"; \
		grep -E "^(PORT|GITHUB_TOKEN|MODEL|TEMPORAL_ADDRESS)" .env || echo "⚠️  Some required variables might be missing"; \
	else \
		echo "❌ .env file not found"; \
		echo "Copy .env.production to .env and configure it"; \
	fi

init-prod: ## Initialize production environment
	@echo "Initializing production environment..."
	@cp .env.production .env
	@echo "✅ Created .env file"
	@echo "⚠️  Please edit .env and configure your secrets"
	@mkdir -p logs data workspace-snapshots workspaces
	@echo "✅ Created required directories"

# SSL/Certificates commands
ssl-cert: ## Generate self-signed SSL certificate (development only)
	mkdir -p config/nginx/ssl
	openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
		-keyout config/nginx/ssl/privkey.pem \
		-out config/nginx/ssl/fullchain.pem \
		-subj "/C=US/ST=State/L=City/O=Organization/CN=localhost"
	@echo "✅ Self-signed certificate created"

# Production setup
setup-prod: init-prod build-images ## Complete production setup
	@echo "✅ Production environment ready"
	@echo ""
	@echo "Next steps:"
	@echo "  1. Edit .env file with your configuration"
	@echo "  2. Run 'make up' to start services"
	@echo "  3. Run 'make health' to check service status"

# Update commands
update: ## Pull latest changes and rebuild
	git pull origin main
	make build-images
	make deploy

# Information commands
info: ## Show service information
	@echo "OpenCode GitHub Bridge - Service Information"
	@echo "==========================================="
	@echo ""
	@echo "Services:"
	@docker-compose -f $(COMPOSE_FILE) ps
	@echo ""
	@echo "URLs:"
	@echo "  - Webhook + UI:  http://localhost:8081"
	@echo "  - Temporal UI:   http://localhost:8080"
	@echo "  - Health Check:  http://localhost:8081/health"
	@echo ""
	@echo "Volumes:"
	@docker volume ls | grep opencode || echo "No volumes found"

# Quick start for development
quick-start: install build ## Quick start for development
	@echo "Starting development server..."
	npm run webhook:dev
