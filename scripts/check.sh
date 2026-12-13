#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
pnpm exec tsc --noEmit
pnpm build
cargo check --manifest-path src-tauri/Cargo.toml
