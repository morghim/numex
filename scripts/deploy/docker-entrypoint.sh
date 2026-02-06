#!/bin/sh
# Docker entrypoint script to fix permissions and start the application

set -e

echo "🔧 Setting up permissions..."

# Fix permissions for mounted volumes (run as root)
# These directories are mounted as named volumes
if [ -d "/workspace" ]; then
    echo "📁 Fixing /workspace permissions..."
    chmod -R 777 /workspace 2>/dev/null || true
    # Ensure nodejs user can write
    chown -R 1001:1001 /workspace 2>/dev/null || true
fi

if [ -d "/app/data" ]; then
    echo "📁 Fixing /app/data permissions..."
    chmod -R 777 /app/data 2>/dev/null || true
    chown -R 1001:1001 /app/data 2>/dev/null || true
fi

if [ -d "/app/logs" ]; then
    echo "📁 Fixing /app/logs permissions..."
    chmod -R 777 /app/logs 2>/dev/null || true
    chown -R 1001:1001 /app/logs 2>/dev/null || true
fi

if [ -d "/app/workspace-snapshots" ]; then
    echo "📁 Fixing /app/workspace-snapshots permissions..."
    chmod -R 777 /app/workspace-snapshots 2>/dev/null || true
    chown -R 1001:1001 /app/workspace-snapshots 2>/dev/null || true
fi

if [ -d "/workspaces" ]; then
    echo "📁 Fixing /workspaces permissions..."
    chmod -R 777 /workspaces 2>/dev/null || true
    chown -R 1001:1001 /workspaces 2>/dev/null || true
    # Specifically fix .git directories and their contents
    find /workspaces -type d -name ".git" -exec chmod -R 777 {} \; 2>/dev/null || true
    find /workspaces -type d -name ".git" -exec chown -R 1001:1001 {} \; 2>/dev/null || true
fi

# Ensure agent command is accessible (create symlink for nodejs user if needed)
if [ -f /root/.local/bin/agent ] && [ ! -f /usr/local/bin/agent ]; then
    echo "🔗 Creating agent symlink for accessibility..."
    ln -sf /root/.local/bin/agent /usr/local/bin/agent || true
    chmod +x /usr/local/bin/agent || true
fi

echo "✅ Permissions fixed"

# Switch to nodejs user if we're running as root
if [ "$(id -u)" = "0" ]; then
    echo "👤 Switching to nodejs user..."
    # Use stdbuf to ensure line-buffered output for real-time logging in Docker
    # -oL: line-buffered stdout (output appears after each newline)
    # -eL: line-buffered stderr (errors appear immediately)
    if command -v stdbuf >/dev/null 2>&1; then
        # Use gosu if available, otherwise fallback to su
        if command -v gosu >/dev/null 2>&1; then
            exec gosu nodejs stdbuf -oL -eL "$@"
        else
            exec su - nodejs -c "exec stdbuf -oL -eL $*"
        fi
    else
        # Fallback if stdbuf is not available
        if command -v gosu >/dev/null 2>&1; then
            exec gosu nodejs "$@"
        else
            exec su - nodejs -c "exec $*"
        fi
    fi
else
    echo "🚀 Starting application as current user..."
    # Use stdbuf for line-buffered output even when not root
    if command -v stdbuf >/dev/null 2>&1; then
        exec stdbuf -oL -eL "$@"
    else
        exec "$@"
    fi
fi
