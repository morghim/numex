#!/bin/bash
# Health Monitoring Script
# Checks the health of all production services

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"

echo "🏥 OpenCode Health Check - $(date)"
echo "==========================================="
echo ""

# Check if Docker is running
if ! docker info > /dev/null 2>&1; then
    echo -e "${RED}❌ Docker is not running${NC}"
    exit 1
fi

# Function to check service health
check_service() {
    local service_name=$1
    local health_cmd=$2
    
    if eval "$health_cmd" > /dev/null 2>&1; then
        echo -e "${GREEN}✅ $service_name is healthy${NC}"
        return 0
    else
        echo -e "${RED}❌ $service_name is unhealthy${NC}"
        return 1
    fi
}

# Function to check container status
check_container() {
    local container_name=$1
    
    if docker ps --filter "name=$container_name" --filter "status=running" | grep -q "$container_name"; then
        local uptime=$(docker inspect --format='{{.State.StartedAt}}' "$container_name")
        echo -e "${GREEN}✅ $container_name is running (started: $uptime)${NC}"
        return 0
    else
        echo -e "${RED}❌ $container_name is not running${NC}"
        return 1
    fi
}

# Initialize counters
total_checks=0
failed_checks=0

# Check PostgreSQL
echo "Checking PostgreSQL..."
total_checks=$((total_checks + 1))
check_container "opencode-postgresql" || failed_checks=$((failed_checks + 1))
check_service "PostgreSQL Health" "docker exec opencode-postgresql pg_isready -U temporal" || failed_checks=$((failed_checks + 1))
echo ""

# Check Temporal
echo "Checking Temporal..."
total_checks=$((total_checks + 1))
check_container "opencode-temporal" || failed_checks=$((failed_checks + 1))
check_service "Temporal Health" "docker exec opencode-temporal tctl --address localhost:7233 cluster health" || failed_checks=$((failed_checks + 1))
echo ""

# Check Temporal UI
echo "Checking Temporal UI..."
total_checks=$((total_checks + 1))
check_container "opencode-temporal-ui" || failed_checks=$((failed_checks + 1))
check_service "Temporal UI Health" "curl -f http://localhost:8080 -s" || failed_checks=$((failed_checks + 1))
echo ""

# Check Webhook Service
echo "Checking Webhook Service..."
total_checks=$((total_checks + 1))
check_container "opencode-webhook" || failed_checks=$((failed_checks + 1))
check_service "Webhook Health" "curl -f http://localhost:8081/health -s" || failed_checks=$((failed_checks + 1))
echo ""

# Check Worker
echo "Checking Temporal Worker..."
total_checks=$((total_checks + 1))
check_container "opencode-worker" || failed_checks=$((failed_checks + 1))
echo ""

# Check disk space
echo "Checking Disk Space..."
df -h / | tail -n +2 | while read -r line; do
    usage=$(echo "$line" | awk '{print $5}' | sed 's/%//')
    if [ "$usage" -gt 80 ]; then
        echo -e "${RED}❌ Disk usage is high: ${usage}%${NC}"
        failed_checks=$((failed_checks + 1))
    else
        echo -e "${GREEN}✅ Disk usage is healthy: ${usage}%${NC}"
    fi
done
echo ""

# Check memory
echo "Checking Memory..."
free -h | grep "Mem:" | while read -r line; do
    total=$(echo "$line" | awk '{print $2}')
    used=$(echo "$line" | awk '{print $3}')
    echo -e "${GREEN}ℹ️  Memory: $used used of $total${NC}"
done
echo ""

# Check Docker stats
echo "Docker Resource Usage:"
docker stats --no-stream --format "table {{.Container}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.NetIO}}" \
    opencode-webhook opencode-worker opencode-temporal opencode-postgresql 2>/dev/null || echo "Unable to get stats"
echo ""

# Summary
echo "==========================================="
if [ $failed_checks -eq 0 ]; then
    echo -e "${GREEN}✅ All checks passed!${NC}"
    exit 0
else
    echo -e "${RED}❌ $failed_checks check(s) failed${NC}"
    echo ""
    echo "View logs:"
    echo "  docker-compose -f $COMPOSE_FILE logs webhook"
    echo "  docker-compose -f $COMPOSE_FILE logs temporal-worker"
    exit 1
fi
