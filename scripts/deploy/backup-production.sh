#!/bin/bash
# Production Backup Script
# Creates backups of database, configuration, and data

set -e

# Configuration
BACKUP_DIR="${BACKUP_DIR:-/opt/backups/opencode-github-bridge}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
TIMESTAMP=$(date +%Y%m%d-%H%M%S)
BACKUP_NAME="backup-$TIMESTAMP"

echo "🔄 Starting backup: $BACKUP_NAME"
echo "==========================================="

# Create backup directory
mkdir -p "$BACKUP_DIR/$BACKUP_NAME"

# Backup PostgreSQL database
echo "📦 Backing up PostgreSQL database..."
docker exec opencode-postgresql pg_dump -U temporal temporal | \
    gzip > "$BACKUP_DIR/$BACKUP_NAME/database.sql.gz"
echo "✅ Database backup completed"

# Backup configuration files
echo "📦 Backing up configuration files..."
cp /opt/opencode-github-bridge/.env "$BACKUP_DIR/$BACKUP_NAME/.env" 2>/dev/null || true
cp /opt/opencode-github-bridge/docker-compose.yml "$BACKUP_DIR/$BACKUP_NAME/" 2>/dev/null || true
echo "✅ Configuration backup completed"

# Backup session data
echo "📦 Backing up session data..."
if [ -d "/opt/opencode-github-bridge/data" ]; then
    tar czf "$BACKUP_DIR/$BACKUP_NAME/data.tar.gz" \
        -C /opt/opencode-github-bridge data/
fi
echo "✅ Session data backup completed"

# Backup logs (last 7 days)
echo "📦 Backing up recent logs..."
if [ -d "/opt/opencode-github-bridge/logs" ]; then
    find /opt/opencode-github-bridge/logs -type f -mtime -7 -exec tar czf "$BACKUP_DIR/$BACKUP_NAME/logs.tar.gz" {} +
fi
echo "✅ Logs backup completed"

# Create backup manifest
cat > "$BACKUP_DIR/$BACKUP_NAME/manifest.txt" <<EOF
Backup created: $(date)
Hostname: $(hostname)
Database: PostgreSQL (temporal)
Files backed up:
  - database.sql.gz (PostgreSQL dump)
  - .env (environment configuration)
  - docker-compose.yml (service configuration)
  - data.tar.gz (session data)
  - logs.tar.gz (recent logs)
EOF

# Calculate backup size
BACKUP_SIZE=$(du -sh "$BACKUP_DIR/$BACKUP_NAME" | cut -f1)
echo ""
echo "✅ Backup completed successfully!"
echo "Location: $BACKUP_DIR/$BACKUP_NAME"
echo "Size: $BACKUP_SIZE"

# Clean up old backups
echo ""
echo "🧹 Cleaning up backups older than $RETENTION_DAYS days..."
find "$BACKUP_DIR" -maxdepth 1 -type d -name "backup-*" -mtime +$RETENTION_DAYS -exec rm -rf {} \;
echo "✅ Cleanup completed"

# List recent backups
echo ""
echo "Recent backups:"
ls -lh "$BACKUP_DIR" | grep "backup-" | tail -5

echo ""
echo "==========================================="
echo "Backup process completed!"
