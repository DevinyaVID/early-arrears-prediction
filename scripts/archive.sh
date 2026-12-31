#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
node scripts/verify.mjs
python3 -m ops.package
