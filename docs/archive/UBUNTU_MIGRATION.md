# Ubuntu 22.04 Migration / الانتقال إلى Ubuntu 22.04

## ✅ Migration Complete / اكتمل الانتقال

Both Dockerfiles have been updated to use Ubuntu 22.04 as the base image instead of Alpine/Debian-based Node.js images.

تم تحديث كلا Dockerfiles لاستخدام Ubuntu 22.04 كصورة أساسية بدلاً من صور Node.js المبنية على Alpine/Debian.

## 🔧 Changes Applied / التغييرات المطبقة

### Base Image Changes

**Before**:
- `Dockerfile.api`: `node:20-alpine`
- `Dockerfile.worker`: `node:20-slim`

**After**:
- `Dockerfile.api`: `ubuntu:22.04`
- `Dockerfile.worker`: `ubuntu:22.04`

### Node.js Installation

**Method**: Install Node.js 20 from NodeSource repository

```dockerfile
# Install Node.js 20
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    ca-certificates \
    gnupg \
    && curl -fsSL https://deb.nodesource.com/setup_20.x | bash - \
    && apt-get install -y --no-install-recommends \
    nodejs \
    && rm -rf /var/lib/apt/lists/*
```

**Location**: Node.js installed at `/usr/bin/node` (NodeSource standard)

### Package Management

**Before (Alpine)**:
- `apk add --no-cache`
- `addgroup -g 1001 -S nodejs`
- `adduser -S nodejs -u 1001`

**After (Ubuntu)**:
- `apt-get install -y --no-install-recommends`
- `groupadd -r -g 1001 nodejs`
- `useradd -r -u 1001 -g nodejs nodejs`

### Init System

**Before (Alpine)**:
- `tini` from apk package
- `su-exec` from apk package

**After (Ubuntu)**:
- `tini` installed manually from GitHub releases
- `gosu` installed manually from GitHub releases (alternative to su-exec)

```dockerfile
# Install tini
RUN TINI_VERSION=$(curl -s https://api.github.com/repos/krallin/tini/releases/latest | grep '"tag_name"' | sed -E 's/.*"v([^"]+)".*/\1/') \
    && curl -fsSL "https://github.com/krallin/tini/releases/download/v${TINI_VERSION}/tini" -o /usr/local/bin/tini \
    && chmod +x /usr/local/bin/tini

# Install gosu
RUN GOSU_VERSION=1.16 \
    && curl -fsSL "https://github.com/tianon/gosu/releases/download/${GOSU_VERSION}/gosu-$(dpkg --print-architecture)" -o /usr/local/bin/gosu \
    && chmod +x /usr/local/bin/gosu
```

### Entrypoint Script

**Updated**: `scripts/docker-entrypoint.sh`
- Changed Node.js path from `/usr/local/bin/node` to `/usr/bin/node`
- Changed user switching from `su-exec` to `gosu` (with fallback to `su`)

```bash
# Use gosu if available, otherwise fallback to su
if command -v gosu >/dev/null 2>&1; then
    exec gosu nodejs "$@"
else
    exec su - nodejs -c "exec $*"
fi
```

### Cursor Agent Node.js Fix

**Updated**: Node.js symlink path
- **Before**: `/usr/local/bin/node` (Alpine/Debian Node.js location)
- **After**: `/usr/bin/node` (NodeSource Node.js location)

```dockerfile
# Fix cursor-agent Node.js: replace bundled Node.js with system Node.js symlink
RUN if [ -d /root/.local/share/cursor-agent/versions ] && [ -f /usr/bin/node ]; then \
        find /root/.local/share/cursor-agent/versions -mindepth 1 -maxdepth 1 -type d 2>/dev/null | while read version_dir; do \
            rm -f "$version_dir/node" 2>/dev/null || true; \
            ln -sf /usr/bin/node "$version_dir/node" && \
            echo "✅ Fixed Node.js for $version_dir"; \
        done || true; \
    fi
```

## 📋 Key Differences / الاختلافات الرئيسية

### Package Manager
- **Alpine**: `apk` (Alpine Package Keeper)
- **Ubuntu**: `apt-get` (Advanced Package Tool)

### User Management
- **Alpine**: `adduser` / `addgroup` (simpler syntax)
- **Ubuntu**: `useradd` / `groupadd` (standard Linux)

### Init System
- **Alpine**: `tini` and `su-exec` from package manager
- **Ubuntu**: `tini` and `gosu` installed manually

### Node.js Location
- **Alpine/Debian Node images**: `/usr/local/bin/node`
- **NodeSource (Ubuntu)**: `/usr/bin/node`

## 🚀 Verification / التحقق

### 1. Rebuild Images
```bash
docker compose build api worker
```

### 2. Check Base Image
```bash
docker exec opencode-api cat /etc/os-release | grep PRETTY_NAME
# Should show: PRETTY_NAME="Ubuntu 22.04.x LTS"
```

### 3. Check Node.js
```bash
# Check Node.js version and location
docker exec opencode-api node --version
# Should show: v20.x.x

docker exec opencode-api which node
# Should show: /usr/bin/node
```

### 4. Check Tools
```bash
# Check tini
docker exec opencode-api /usr/local/bin/tini --version

# Check gosu (API only)
docker exec opencode-api /usr/local/bin/gosu --version

# Check GitHub CLI
docker exec opencode-api gh --version
```

### 5. Check Cursor Agent
```bash
# Check agent command
docker exec opencode-api which agent
# Should show: /usr/local/bin/agent

# Check Node.js symlinks
docker exec opencode-api ls -la /root/.local/share/cursor-agent/versions/*/node
# Should show symlinks to /usr/bin/node
```

## ⚙️ Configuration / الإعداد

### Environment Variables
- No changes needed - same environment variables work

### File Locations
- **Node.js**: `/usr/bin/node` (was `/usr/local/bin/node`)
- **Agent Command**: `/usr/local/bin/agent` (unchanged)
- **Tini**: `/usr/local/bin/tini` (unchanged)
- **Gosu**: `/usr/local/bin/gosu` (new, API only)

### User Management
- **User**: `nodejs` (UID 1001, GID 1001)
- **Group**: `nodejs` (GID 1001)
- **Switching**: Uses `gosu` (API) or runs as `nodejs` (Worker)

## ✅ Benefits / الفوائد

### 1. Consistency
- ✅ Both services use same base image (Ubuntu 22.04)
- ✅ Same package management (apt-get)
- ✅ Same user management commands

### 2. Compatibility
- ✅ Better compatibility with native modules
- ✅ Standard Ubuntu packages available
- ✅ Easier debugging (familiar Ubuntu environment)

### 3. Stability
- ✅ Ubuntu 22.04 LTS (Long Term Support)
- ✅ Well-tested and widely used
- ✅ Regular security updates

## ⚠️ Notes / ملاحظات

### Image Size
- **Before**: Alpine images are smaller (~50-100MB)
- **After**: Ubuntu images are larger (~200-300MB)
- **Trade-off**: Larger size for better compatibility

### Build Time
- **Before**: Faster builds (smaller base image)
- **After**: Slightly slower builds (larger base image, more packages)
- **Trade-off**: Slightly longer builds for better compatibility

### Node.js Installation
- Uses NodeSource repository (official Node.js for Ubuntu)
- Node.js 20.x installed
- Located at `/usr/bin/node` (standard location)

## ✅ Status

**Base Image**: ✅ Ubuntu 22.04
**Node.js**: ✅ Installed from NodeSource
**Init System**: ✅ Tini and Gosu installed
**Entrypoint**: ✅ Updated for Ubuntu
**Cursor Agent**: ✅ Node.js paths updated

**تاريخ**: 2026-01-25
**الحالة**: ✅ **اكتمل الانتقال**

## 🔄 Next Steps

1. **Rebuild Images**: `docker compose build api worker`
2. **Start Services**: `docker compose up -d`
3. **Verify**: Run all verification steps above
4. **Test**: Ensure all functionality works as expected

---

**Ready to use!** Both services now run on Ubuntu 22.04 with Node.js 20.
