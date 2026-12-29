#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PID_FILE="$ROOT_DIR/.mono.pids"

# Clean up any stale processes first if PID file exists
if [[ -f "$PID_FILE" ]]; then
  "$ROOT_DIR/stop.sh" >/dev/null 2>&1 || true
fi

echo "Starting MONO backend (FastAPI on http://127.0.0.1:8000)..."
(cd "$ROOT_DIR/backend" && .venv/bin/uvicorn main:app --host 127.0.0.1 --port 8000 --reload) &
BACK_PID=$!

echo "Starting MONO frontend (Vite on http://127.0.0.1:5173)..."
(cd "$ROOT_DIR/frontend" && npm run dev) &
FRONT_PID=$!

printf "%s\n%s\n" "$BACK_PID" "$FRONT_PID" > "$PID_FILE"

cleanup() {
  rm -f "$PID_FILE"
  kill "$BACK_PID" "$FRONT_PID" 2>/dev/null || true
}

trap cleanup EXIT INT TERM
wait
