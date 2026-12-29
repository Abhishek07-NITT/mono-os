#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PID_FILE="$ROOT_DIR/.mono.pids"
STOPPED=0

stop_pid_tree() {
  local pid="$1"
  if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
    # Stop child processes first (e.g., uvicorn reloader / vite node child)
    pkill -TERM -P "$pid" 2>/dev/null || true
    kill -TERM "$pid" 2>/dev/null || true
    STOPPED=1
  fi
}

if [[ -f "$PID_FILE" ]]; then
  while IFS= read -r pid; do
    stop_pid_tree "$pid"
  done < "$PID_FILE"
  rm -f "$PID_FILE"
fi

# Fallback: stop any remaining MONO uvicorn/vite processes scoped to this directory
if pkill -TERM -f "$ROOT_DIR/backend/.venv/bin/uvicorn" 2>/dev/null; then
  STOPPED=1
fi
if pkill -TERM -f "$ROOT_DIR/frontend/node_modules/.bin/vite" 2>/dev/null; then
  STOPPED=1
fi

if [[ "$STOPPED" -eq 1 ]]; then
  echo "MONO stopped."
else
  echo "MONO is not running."
fi
