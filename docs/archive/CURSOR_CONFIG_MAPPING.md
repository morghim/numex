# Cursor Config Mapping / تعيين إعدادات Cursor

## ✅ Configuration Complete / اكتمل الإعداد

Cursor global config directory from host (`~/cursor`) is now mapped to containers.

تم تعيين مجلد إعدادات Cursor العام من الـ host (`~/cursor`) إلى الحاويات.

## 🔧 Changes Applied / التغييرات المطبقة

### docker-compose.yml

Added volume mount for Cursor config in both **Worker** and **API** services:

```yaml
volumes:
  # ... existing volumes ...
  # Mount Cursor global config from host
  - ${HOME}/cursor:/root/.cursor:ro
```

**Mapping Details**:
- **Host Path**: `~/cursor` (expands to `${HOME}/cursor`)
- **Container Path**: `/root/.cursor`
- **Mode**: Read-only (`ro`)

## 📋 Configuration / الإعداد

### Host Directory

Ensure the Cursor config directory exists on the host:

```bash
# Create Cursor config directory if it doesn't exist
mkdir -p ~/cursor

# Verify it exists
ls -la ~/cursor
```

### Container Access

The config is mounted at `/root/.cursor` in both containers:
- **API Service**: `/root/.cursor`
- **Worker Service**: `/root/.cursor`

### Read-Only Mode

The mount is read-only (`ro`) for security:
- Prevents containers from modifying host config
- Host config remains unchanged
- Safe for production use

## 🚀 Usage / الاستخدام

### 1. Prepare Host Directory

```bash
# Create Cursor config directory
mkdir -p ~/cursor

# Add your Cursor configuration files
# (e.g., settings.json, keybindings.json, etc.)
```

### 2. Restart Services

```bash
# Restart to apply volume mount changes
docker compose restart api worker

# Or rebuild and start
docker compose up -d
```

### 3. Verify Mapping

```bash
# Check if config is mounted in API container
docker exec opencode-api ls -la /root/.cursor

# Check if config is mounted in Worker container
docker exec temporal-worker ls -la /root/.cursor

# Verify files are accessible
docker exec opencode-api cat /root/.cursor/settings.json 2>/dev/null || echo "Config file not found"
```

## 📁 Directory Structure / هيكل المجلد

### Host Structure

```
~/cursor/
├── settings.json          # Cursor settings
├── keybindings.json       # Keyboard shortcuts
├── snippets/              # Code snippets
└── ...                    # Other Cursor config files
```

### Container Structure

```
/root/.cursor/
├── settings.json          # (mapped from host)
├── keybindings.json       # (mapped from host)
├── snippets/              # (mapped from host)
└── ...                   # (mapped from host)
```

## ⚙️ Environment Variable / متغير البيئة

The mount uses `${HOME}` environment variable:
- Automatically expands to your home directory
- Works with different users
- No need to hardcode paths

**Example**:
- If `HOME=/home/github`, then `~/cursor` → `/home/github/cursor`
- If `HOME=/root`, then `~/cursor` → `/root/cursor`

## ⚠️ Notes / ملاحظات

### Read-Only Mount

- Config is mounted as **read-only** (`ro`)
- Containers cannot modify host config
- Changes must be made on the host
- Restart containers to pick up changes

### Path Resolution

- `${HOME}` is resolved by docker-compose
- Ensure `HOME` is set in your environment
- Or use absolute path: `/home/github/cursor:/root/.cursor:ro`

### Permissions

- Ensure host directory is readable
- Container runs as root initially (API) or nodejs (Worker)
- Both can access `/root/.cursor`

### Missing Directory

If `~/cursor` doesn't exist:
- Docker will create an empty directory
- Or mount will fail silently (check logs)
- Create directory before starting containers

## ✅ Status

**Cursor Config Mapping**: ✅ Added to both API and Worker services
**Host Path**: `~/cursor` (${HOME}/cursor)
**Container Path**: `/root/.cursor`
**Mode**: Read-only

**تاريخ**: 2026-01-25
**الحالة**: ✅ **اكتمل الإعداد**

## 🔄 Next Steps

1. **Create config directory**: `mkdir -p ~/cursor`
2. **Add Cursor config files** to `~/cursor/`
3. **Restart services**: `docker compose restart api worker`
4. **Verify**: Check `/root/.cursor` in containers

---

**Ready to use!** Cursor global config is now mapped from host to containers.
