#!/bin/bash
set -eu
cd "$(dirname "$0")"
if ! command -v node >/dev/null; then
  echo "请先安装 Node.js 22 或更高版本（需内置 WebSocket）。" >&2
  exit 1
fi
if ! node -e 'process.exit(typeof WebSocket === "function" ? 0 : 1)'; then
  echo "当前 Node.js 缺少 WebSocket，千川浏览器采集需要 Node.js 22 或更高版本。" >&2
fi
# Keep the existing browser storage origin and the extension's local port.
export LIVEPLAN_PORT="${LIVEPLAN_PORT:-8765}"
exec node live/local-backend/server.js
