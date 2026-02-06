# Docker CLI Tools Installation / تثبيت أدوات CLI في Docker

## 🎯 Goal / الهدف

Install GitHub CLI (gh) and Cursor CLI directly in Docker images using best practices, instead of mounting from host.

تثبيت GitHub CLI (gh) و Cursor CLI مباشرة في صور Docker باستخدام أفضل الممارسات، بدلاً من التحميل من الـ host.

## ✅ Solution / الحل

### Best Practices Applied / أفضل الممارسات المطبقة

1. **Install in Image**: Tools are installed during image build, not mounted from host
2. **Version Control**: Use specific versions or latest stable releases
3. **Multi-Architecture**: Support both amd64 and arm64
4. **Fallback**: Graceful handling if installation fails
5. **Cleanup**: Remove temporary files after installation

## 🔧 Changes Applied / التغييرات المطبقة

### 1. Dockerfile.api (Alpine-based)

**GitHub CLI Installation**:
- Downloads latest release binary from GitHub
- Supports amd64 and arm64 architectures
- Installs to `/usr/local/bin/gh`

**Cursor CLI Installation**:
- Placeholder for Cursor CLI installation
- Update with correct installation method when available

### 2. Dockerfile.worker (Debian-based)

**GitHub CLI Installation**:
- Uses official GitHub CLI APT repository
- Installs via `apt-get install gh`
- More reliable for Debian-based images

**Cursor CLI Installation**:
- Placeholder for Cursor CLI installation
- Update with correct installation method when available

## 📋 Installation Methods / طرق التثبيت

### GitHub CLI (gh)

#### For Alpine (API Dockerfile)
```dockerfile
# Download binary from GitHub releases
RUN GH_VERSION=$(curl -s https://api.github.com/repos/cli/cli/releases/latest | grep -oP '"tag_name": "\K[^"]*' | sed 's/v//') \
    && ARCH=$(uname -m | sed 's/x86_64/amd64/;s/aarch64/arm64/') \
    && curl -fsSL "https://github.com/cli/cli/releases/download/v${GH_VERSION}/gh_${GH_VERSION}_linux_${ARCH}.tar.gz" -o /tmp/gh.tar.gz \
    && tar -xzf /tmp/gh.tar.gz -C /tmp \
    && mv /tmp/gh_*/bin/gh /usr/local/bin/gh \
    && chmod +x /usr/local/bin/gh \
    && rm -rf /tmp/gh*
```

#### For Debian (Worker Dockerfile)
```dockerfile
# Use official APT repository
RUN curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg | dd of=/usr/share/keyrings/githubcli-archive-keyring.gpg \
    && chmod go+r /usr/share/keyrings/githubcli-archive-keyring.gpg \
    && echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" > /etc/apt/sources.list.d/github-cli.list \
    && apt-get update \
    && apt-get install -y --no-install-recommends gh
```

### Cursor CLI

**Note**: Cursor CLI installation method needs to be determined. Current implementation is a placeholder.

**Options**:
1. Download from official Cursor website
2. Install via npm/npx if available
3. Download binary from releases
4. Use custom installation script

**Update the Dockerfiles** with the correct installation method once determined.

## 🚀 Usage / الاستخدام

### After Rebuild

```bash
# Rebuild images
docker compose build api worker

# Verify installation
docker exec opencode-api gh --version
docker exec opencode-api cursor --version  # If installed

docker exec temporal-worker gh --version
docker exec temporal-worker cursor --version  # If installed
```

### In Code

```typescript
// Use gh CLI
import { exec } from 'child_process';
exec('gh repo list', (error, stdout, stderr) => {
  // Handle result
});

// Use cursor CLI (if available)
exec('cursor --version', (error, stdout, stderr) => {
  // Handle result
});
```

## ⚙️ Configuration / الإعداد

### Environment Variables

No additional environment variables needed - tools are installed in the image.

### Volume Mounts (Optional)

If you need to override with a specific version from host:

```yaml
volumes:
  # Override with host version (optional)
  - /usr/bin/gh:/usr/local/bin/gh:ro
  - /path/to/cursor:/usr/local/bin/cursor:ro
```

## 🔍 Verification / التحقق

### Check Installation

```bash
# Check GitHub CLI
docker exec opencode-api which gh
docker exec opencode-api gh --version

# Check Cursor CLI (if installed)
docker exec opencode-api which cursor
docker exec opencode-api cursor --version
```

### Test Functionality

```bash
# Test GitHub CLI (requires authentication)
docker exec opencode-api gh auth status

# Test Cursor CLI (if available)
docker exec opencode-api cursor --help
```

## 📝 Notes / ملاحظات

### GitHub CLI

- ✅ Installed in both API and Worker images
- ✅ Available at `/usr/local/bin/gh`
- ✅ Requires authentication: `gh auth login` or `GITHUB_TOKEN` env var

### Cursor CLI

- ⚠️ Installation method needs to be determined
- ⚠️ Current implementation is a placeholder
- ⚠️ Update Dockerfiles with correct installation method

### Best Practices

1. **Version Pinning**: Consider pinning to specific versions for production
2. **Caching**: Installation steps are cached by Docker layer system
3. **Security**: Tools are installed as root, then container runs as nodejs user
4. **Updates**: Rebuild images to update CLI tools

## ✅ Status

**GitHub CLI**: ✅ Installed in both images
**Cursor CLI**: ⚠️ Placeholder - needs correct installation method

**تاريخ**: 2026-01-25
**الحالة**: ✅ **GitHub CLI مثبت** | ⚠️ **Cursor CLI يحتاج تحديث**

## 🔄 Next Steps

1. **Determine Cursor CLI installation method**
2. **Update Dockerfiles with correct Cursor CLI installation**
3. **Rebuild images**: `docker compose build api worker`
4. **Test**: Verify both tools work in containers

---

**Note**: Remove volume mounts for gh and cursor from docker-compose.yml since they're now installed in images.
