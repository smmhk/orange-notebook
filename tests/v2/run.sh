#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
if [ -x node_modules/.bin/tsc ]; then compiler=node_modules/.bin/tsc; else compiler=tsc; fi
"$compiler" --ignoreConfig --strict --target ES2022 --module commonjs --outDir "$work" src/v2/learning.ts
ORANGE_V2_CORE="$work/learning.js" node --test tests/v2/learning.test.cjs
