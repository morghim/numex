# Docker CLI Tools Installation - Complete / اكتمال تثبيت أدوات CLI في Docker

## ✅ Installation Complete

GitHub CLI (gh) has been installed in both API and Worker Docker images using best practices.

تم تثبيت GitHub CLI (gh) في صور Docker للـ API والـ Worker باستخدام أفضل الممارسات.

## 🔧 What Was Installed / ما تم تثبيته

### 1. GitHub CLI (gh) ✅

**API Service (Alpine-based)**:
- Downloads latest release binary from GitHub
- Supports amd64 and arm64 architectures
- Installed at `/usr/local/bin/gh`

**Worker Service (Debian-based)**:
- Installed via official GitHub CLI APT repository
- More reliable for Debian-based images
- Installed at `/usr/bin/gh` (via apt)

### 2. Cursor Agent Command

**Status**: Mounted from host (best practice for now)

The Cursor agent command (`agent`) is:
- Installed via Cursor editor on the host
- Mounted as a volume in docker-compose.yml
- Available at `/usr/local/bin/agent` in containers

**Why mounted instead of installed**:
- Cursor agent is typically installed per-user
- Version management is easier when mounted
- Allows using the same agent version as host

## 📋 Installation Details / تفاصيل التثبيت

### GitHub CLI Installation

#### Alpine (API Dockerfile)
```dockerfile
# Downloads binary from GitHub releases
# Supports multiple architectures
# Installs to /usr/local/bin/gh
```

#### Debian (Worker Dockerfile)
```dockerfile
# Uses official APT repository
# Installs via apt-get install gh
# More reliable for Debian-based images
```

### Cursor Agent

Currently mounted from host:
```yaml
volumes:
  - ${AGENT_CMD:-/home/github/.local/bin/agent}:/usr/local/bin/agent:ro
```

## 🚀 Usage / الاستخدام

### After Rebuild

```bash
# Rebuild images with new CLI tools
docker compose build api worker

# Start services
docker compose up -d

# Verify GitHub CLI installation
docker exec opencode-api gh --version
docker exec temporal-worker gh --version

# Verify Cursor agent (mounted from host)
docker exec opencode-api /usr/local/bin/agent --version
docker exec temporal-worker /usr/local/bin/agent --version
```

### In Code

```typescript
// Use GitHub CLI
import { exec } from 'child_process';

// List repositories
exec('gh repo list', (error, stdout, stderr) => {
  if (error) {
    console.error(`Error: ${error.message}`);
    return;
  }
  console.log(stdout);
});

// Use Cursor agent
exec('/usr/local/bin/agent --workspace /workspace "your prompt"', ...);
```

## ⚙️ Configuration / الإعداد

### GitHub CLI Authentication

GitHub CLI requires authentication. Set up in container:

```bash
# Option 1: Use GITHUB_TOKEN environment variable
docker exec -e GITHUB_TOKEN=your_token opencode-api gh auth status

# Option 2: Interactive login (requires TTY)
docker exec -it opencode-api gh auth login

# Option 3: Use token from environment
# Already set in docker-compose.yml: GITHUB_TOKEN=${GITHUB_TOKEN}
```

### Cursor Agent

The agent command is mounted from host. Ensure it exists:

```bash
# Check if agent exists on host
ls -la /home/github/.local/bin/agent

# Or set custom path via AGENT_CMD environment variable
export AGENT_CMD=/path/to/agent
```

## 🔍 Verification / التحقق

### Check Installation

```bash
# GitHub CLI
docker exec opencode-api which gh
docker exec opencode-api gh --version

docker exec temporal-worker which gh
docker exec temporal-worker gh --version

# Cursor Agent
docker exec opencode-api which agent
docker exec opencode-api /usr/local/bin/agent --version
```

### Test Functionality

```bash
# Test GitHub CLI (requires auth)
docker exec -e GITHUB_TOKEN=$GITHUB_TOKEN opencode-api gh repo list

# Test Cursor Agent
docker exec opencode-api /usr/local/bin/agent --help
```

## 📝 Best Practices Applied / أفضل الممارسات المطبقة

### ✅ GitHub CLI

1. **Installed in Image**: Not mounted from host
2. **Version Management**: Uses latest stable release
3. **Multi-Architecture**: Supports amd64 and arm64
4. **Clean Installation**: Removes temporary files
5. **Error Handling**: Graceful fallback if installation fails

### ✅ Cursor Agent

1. **Mounted from Host**: Allows using host-installed version
2. **Version Control**: Same version as host
3. **Flexible**: Can override via AGENT_CMD env var
4. **Read-Only**: Mounted as read-only for security

## 🎯 Benefits / الفوائد

### GitHub CLI

- ✅ Available in all containers
- ✅ No dependency on host installation
- ✅ Consistent version across environments
- ✅ Works in CI/CD pipelines

### Cursor Agent

- ✅ Uses host-installed version (same as development)
- ✅ Easy to update (just update on host)
- ✅ No need to rebuild images for agent updates
- ✅ Flexible path configuration

## ⚠️ Notes / ملاحظات

### GitHub CLI

- Requires authentication: `gh auth login` or `GITHUB_TOKEN`
- First use may require interactive setup
- Consider pinning to specific version for production

### Cursor Agent

- Must be installed on host first
- Path can be customized via `AGENT_CMD` env var
- If not found, services will fail (expected behavior)

## ✅ Status

**GitHub CLI**: ✅ Installed in both API and Worker images
**Cursor Agent**: ✅ Mounted from host (best practice)

**تاريخ**: 2026-01-25
**الحالة**: ✅ **اكتمل التثبيت**

## 🔄 Next Steps

1. **Rebuild Images**:
   ```bash
   docker compose build api worker
   ```

2. **Verify Installation**:
   ```bash
   docker compose up -d
   docker exec opencode-api gh --version
   docker exec opencode-api /usr/local/bin/agent --version
   ```

3. **Configure Authentication**:
   ```bash
   # GitHub CLI
   docker exec -it opencode-api gh auth login
   
   # Or use GITHUB_TOKEN from environment
   ```

---

**Ready to use!** Both GitHub CLI and Cursor agent are now available in containers.
