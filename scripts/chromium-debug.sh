#!/bin/bash
# Launch Chromium with remote debugging for Cursor Chrome DevTools MCP (Arch Linux).
# Usage: ./scripts/chromium-debug.sh [URL]
set -euo pipefail
URL="${1:-http://localhost:8069}"

if command -v chromium-mcp-debug >/dev/null 2>&1; then
  exec chromium-mcp-debug "$URL"
fi
if command -v chromium >/dev/null 2>&1; then
  exec chromium --remote-debugging-port=9222 "$URL"
fi
echo "Install Chromium (pacman -S chromium) or chromium-mcp-debug." >&2
exit 1