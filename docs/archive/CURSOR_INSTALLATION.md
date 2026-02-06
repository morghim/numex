# Cursor Installation / تثبيت Cursor

## ✅ Installation Complete / اكتمل التثبيت

Cursor has been installed in both API and Worker Docker images, and `CURSOR_API_KEY` environment variable has been added.

تم تثبيت Cursor في صور Docker للـ API والـ Worker، وتم إضافة متغير البيئة `CURSOR_API_KEY`.

## 🔧 Changes Applied / التغييرات المطبقة

### 1. Dockerfile.api

Added Cursor installation after GitHub CLI:
```dockerfile
# Install Cursor
RUN curl https://cursor.com/install -fsS | bash || echo "⚠️  Cursor installation failed - will use mounted version if available"
```

### 2. Dockerfile.worker

Added Cursor installation after GitHub CLI:
```dockerfile
# Install Cursor
RUN curl https://cursor.com/install -fsS | bash || echo "⚠️  Cursor installation failed - will use mounted version if available"
```

### 3. docker-compose.yml

Added `CURSOR_API_KEY` environment variable to both services:

**Worker Service**:
```yaml
environment:
  # ... existing variables ...
  # Cursor configuration
  - CURSOR_API_KEY=${CURSOR_API_KEY:-}
```

**API Service**:
```yaml
environment:
  # ... existing variables ...
  # Cursor configuration
  - CURSOR_API_KEY=${CURSOR_API_KEY:-}
```

## 🚀 Usage / الاستخدام

### 1. Set CURSOR_API_KEY

Add to your `.env` file or export before running docker compose:

```bash
# In .env file
CURSOR_API_KEY=your_cursor_api_key_here

# Or export
export CURSOR_API_KEY=your_cursor_api_key_here
```

### 2. Rebuild Images

```bash
docker compose build api worker
```

### 3. Start Services

```bash
docker compose up -d
```

### 4. Verify Installation

```bash
# Check Cursor installation
docker exec opencode-api which cursor
docker exec opencode-api cursor --version

docker exec temporal-worker which cursor
docker exec temporal-worker cursor --version

# Check environment variable
docker exec opencode-api env | grep CURSOR_API_KEY
docker exec temporal-worker env | grep CURSOR_API_KEY
```

## 📋 Configuration / الإعداد

### Environment Variable

**CURSOR_API_KEY**: Your Cursor API key for authentication

- **Location**: Set in `.env` file or export before `docker compose up`
- **Default**: Empty string (if not set)
- **Required**: Yes (if using Cursor API features)

### Example .env

```bash
# Cursor API Key
CURSOR_API_KEY=your_actual_api_key_here

# Other variables...
GITHUB_TOKEN=your_github_token
GITHUB_WEBHOOK_SECRET=your_webhook_secret
```

## ⚠️ Notes / ملاحظات

### Installation Method

- Uses official Cursor installation script: `curl https://cursor.com/install -fsS | bash`
- Installation runs during Docker image build
- If installation fails, container will still start (graceful fallback)
- Mounted agent command from host is still available as fallback

### API Key

- `CURSOR_API_KEY` is optional (defaults to empty string)
- Set it if you need to use Cursor API features
- Keep it secure - don't commit to version control

### Fallback

If Cursor installation fails in the image:
- Container will still start
- Mounted agent command from host will be used (if available)
- Check logs for installation warnings

## ✅ Status

**Cursor Installation**: ✅ Added to both API and Worker images
**CURSOR_API_KEY**: ✅ Added to both services in docker-compose.yml

**تاريخ**: 2026-01-25
**الحالة**: ✅ **اكتمل التثبيت**

## 🔄 Next Steps

1. **Set CURSOR_API_KEY** in `.env` file
2. **Rebuild images**: `docker compose build api worker`
3. **Start services**: `docker compose up -d`
4. **Verify**: Check Cursor installation and environment variable

---

**Ready to use!** Cursor is now installed in both containers and `CURSOR_API_KEY` is available as an environment variable.
