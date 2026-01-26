# CLI Tools Installation Summary / ملخص تثبيت أدوات CLI

## ✅ Completed / مكتمل

### GitHub CLI (gh) ✅

**Installed in**:
- ✅ API Service (Alpine-based)
- ✅ Worker Service (Debian-based)

**Installation Method**:
- **Alpine**: Downloads binary from GitHub releases
- **Debian**: Uses official APT repository

**Location**: `/usr/local/bin/gh` (API) or `/usr/bin/gh` (Worker)

### Cursor Agent Command ✅

**Status**: Mounted from host (recommended approach)

**Location**: `/usr/local/bin/agent` (mounted from host)

**Configuration**: Set via `AGENT_CMD` environment variable

## 🚀 Quick Start / البدء السريع

### 1. Rebuild Images

```bash
docker compose build api worker
```

### 2. Start Services

```bash
docker compose up -d
```

### 3. Verify Installation

```bash
# GitHub CLI
docker exec opencode-api gh --version
docker exec temporal-worker gh --version

# Cursor Agent
docker exec opencode-api /usr/local/bin/agent --version
```

### 4. Configure GitHub CLI (if needed)

```bash
# Option 1: Use environment variable (already set)
# GITHUB_TOKEN is already in docker-compose.yml

# Option 2: Interactive login
docker exec -it opencode-api gh auth login
```

## 📋 Files Modified / الملفات المعدلة

1. ✅ `Dockerfile.api` - Added GitHub CLI installation
2. ✅ `Dockerfile.worker` - Added GitHub CLI installation
3. ✅ `docker-compose.yml` - Updated volume comments

## ✅ Status

**GitHub CLI**: ✅ Installed in images
**Cursor Agent**: ✅ Mounted from host

**تاريخ**: 2026-01-25
**الحالة**: ✅ **اكتمل التثبيت**
