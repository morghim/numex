# UI Access Guide / دليل الوصول إلى الواجهات

## 🌐 Available UIs / الواجهات المتاحة

### 1. Temporal UI (Workflow Management) / واجهة Temporal (إدارة سير العمل)

**Purpose:** Monitor and manage Temporal workflows, activities, and workers

**Access:**
- **Local:** http://localhost:8080
- **Network:** http://YOUR_SERVER_IP:8080

**Features:**
- View running workflows
- Monitor worker status
- Check workflow history
- View activity executions
- Debug workflow issues

**Status:** ✅ Running and accessible

---

### 2. Webhook/API Server (Health & API) / خادم Webhook/API

**Purpose:** Health checks and API endpoints

**Access:**
- **Health Endpoint:** http://localhost:8081/health
- **API Base:** http://localhost:8081/api
- **Network:** http://YOUR_SERVER_IP:8081

**Endpoints:**
- `GET /health` - Health check
- `POST /webhook` - GitHub webhook receiver
- `GET /api/*` - API routes (if configured)

**Status:** ✅ Running and responding

---

## 🚀 Quick Access / الوصول السريع

### From Local Machine / من الجهاز المحلي

```bash
# Temporal UI
open http://localhost:8080
# or
xdg-open http://localhost:8080  # Linux
# or
start http://localhost:8080     # Windows

# Webhook Health
curl http://localhost:8081/health
```

### From Remote Machine / من جهاز بعيد

Replace `localhost` with your server's IP address:

```bash
# Get server IP
hostname -I

# Access Temporal UI
http://YOUR_SERVER_IP:8080

# Access Webhook
http://YOUR_SERVER_IP:8081/health
```

---

## 📋 Port Information / معلومات المنافذ

| Service | Port | URL | Status |
|---------|------|-----|--------|
| Temporal UI | 8080 | http://localhost:8080 | ✅ Running |
| Webhook/API | 8081 | http://localhost:8081 | ✅ Running |
| Temporal Server | 7233 | tcp://localhost:7233 | ✅ Running |
| PostgreSQL | 5432 | tcp://localhost:5432 | ✅ Running |

---

## 🔍 Verification / التحقق

### Check if UIs are accessible:

```bash
# Check Temporal UI
curl -I http://localhost:8080
# Should return: HTTP/1.1 200 OK

# Check Webhook
curl http://localhost:8081/health
# Should return: {"status":"ok",...}
```

### Check Docker services:

```bash
docker compose -f docker-compose.prod.yml ps
```

---

## 🌍 Network Access / الوصول عبر الشبكة

### If accessing from another machine:

1. **Find your server IP:**
   ```bash
   hostname -I
   # or
   ip addr show
   ```

2. **Ensure firewall allows ports:**
   ```bash
   # Check if ports are open
   sudo ufw status
   
   # If needed, allow ports
   sudo ufw allow 8080/tcp  # Temporal UI
   sudo ufw allow 8081/tcp  # Webhook
   ```

3. **Access from browser:**
   - Temporal UI: `http://YOUR_SERVER_IP:8080`
   - Webhook: `http://YOUR_SERVER_IP:8081/health`

---

## 🔐 Security Notes / ملاحظات الأمان

⚠️ **Important:** These UIs are exposed on all network interfaces (0.0.0.0)

**For Production:**
- Use reverse proxy (nginx) with SSL/TLS
- Implement authentication
- Restrict access with firewall rules
- Use VPN or SSH tunnel for secure access

---

## 📱 Quick Test / اختبار سريع

```bash
# Test Temporal UI
curl -s http://localhost:8080 | grep -i "temporal" | head -3

# Test Webhook
curl -s http://localhost:8081/health | jq .

# Check all services
docker compose -f docker-compose.prod.yml ps
```

---

## ✅ Current Status / الحالة الحالية

- ✅ Temporal UI: **Accessible** at http://localhost:8080
- ✅ Webhook API: **Responding** at http://localhost:8081/health
- ✅ All services: **Running**

---

**Last Updated:** 2026-01-24
