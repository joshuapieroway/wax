#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

if ! command -v pnpm >/dev/null 2>&1; then
  echo "Wax needs pnpm (https://pnpm.io)." >&2
  exit 1
fi

if [ ! -d node_modules ]; then
  pnpm install
fi

exec pnpm tauri dev
